'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs/promises');
const { createPocketBeamServer, getLanAddresses, safeFilename, safeRelativePath, safeMime, parseByteRange, formatBytes } = require('../server');

test('filename and MIME sanitizers reject unsafe input', () => {
  assert.equal(safeFilename('../../hello?.txt'), 'hello_.txt');
  assert.equal(safeFilename(''), 'file');
  assert.equal(safeMime('IMAGE/PNG; charset=utf-8'), 'image/png');
  assert.equal(safeMime('nonsense'), 'application/octet-stream');
});

test('LAN address discovery prioritises Wi-Fi and physical adapters over virtual adapters', () => {
  const interfaces = {
    'vEthernet (WSL)': [{ address: '192.168.1.10', family: 'IPv4', internal: false }],
    'Wi-Fi': [{ address: '10.0.0.22', family: 'IPv4', internal: false }],
    'Ethernet': [{ address: '192.168.1.20', family: 4, internal: false }],
    'Loopback Pseudo-Interface 1': [{ address: '127.0.0.1', family: 'IPv4', internal: true }],
    'Local Area Connection* 1': [{ address: '169.254.10.2', family: 'IPv4', internal: false }],
    'DockerNAT': [{ address: '172.20.0.1', family: 'IPv4', internal: false }],
  };

  assert.deepEqual(getLanAddresses(interfaces), [
    { name: 'Wi-Fi', address: '10.0.0.22' },
    { name: 'Ethernet', address: '192.168.1.20' },
    { name: 'DockerNAT', address: '172.20.0.1' },
    { name: 'vEthernet (WSL)', address: '192.168.1.10' },
  ]);
});

test('PocketBeam binds all IPv4 interfaces by default for local-network clients', () => {
  const app = createPocketBeamServer();
  assert.equal(app.host, '0.0.0.0');
});

test('byte range parser supports normal and suffix ranges', () => {
  assert.deepEqual(parseByteRange('bytes=2-5', 10), { start: 2, end: 5 });
  assert.deepEqual(parseByteRange('bytes=-3', 10), { start: 7, end: 9 });
  assert.deepEqual(parseByteRange('bytes=8-', 10), { start: 8, end: 9 });
  assert.deepEqual(parseByteRange('bytes=12-20', 10), { invalid: true });
  assert.equal(parseByteRange(undefined, 10), null);
});

test('PocketBeam API protects access, streams uploads, supports Range, notes and deletion', async (t) => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pocketbeam-test-'));
  const app = createPocketBeamServer({ host: '127.0.0.1', port: 0, dataDir: tempDir, maxFileBytes: 1024 * 1024 });
  const address = await app.listen();
  const base = `http://127.0.0.1:${address.port}`;
  const headers = { Authorization: `Bearer ${app.token}` };
  t.after(async () => {
    await app.close();
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  const home = await fetch(base);
  assert.equal(home.status, 200);
  assert.match(await home.text(), /PocketBeam/);

  const locked = await fetch(`${base}/api/files`);
  assert.equal(locked.status, 401);

  const content = Buffer.from('PocketBeam range test');
  const uploaded = await fetch(`${base}/api/upload?name=${encodeURIComponent('hello world.txt')}`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'text/plain', 'Content-Length': String(content.length) },
    body: content,
  });
  assert.equal(uploaded.status, 201);
  const uploadPayload = await uploaded.json();
  assert.equal(uploadPayload.file.originalName, 'hello world.txt');
  assert.equal(uploadPayload.file.size, content.length);
  const id = uploadPayload.file.id;

  const range = await fetch(`${base}/api/files/${id}/content?key=${encodeURIComponent(app.token)}`, {
    headers: { Range: 'bytes=2-6' },
  });
  assert.equal(range.status, 206);
  assert.equal(range.headers.get('content-range'), `bytes 2-6/${content.length}`);
  assert.equal(await range.text(), 'cketB');

  const notes = await fetch(`${base}/api/notes`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: 'https://example.com' }),
  });
  assert.equal(notes.status, 201);
  assert.equal((await notes.json()).note.kind, 'link');

  const list = await fetch(`${base}/api/files`, { headers });
  assert.equal((await list.json()).files.length, 1);

  const deleted = await fetch(`${base}/api/files/${id}`, { method: 'DELETE', headers });
  assert.equal(deleted.status, 200);
  const missing = await fetch(`${base}/api/files/${id}/content?key=${encodeURIComponent(app.token)}`);
  assert.equal(missing.status, 404);
});


test('relative paths are normalized and cannot escape the shared folder', () => {
  assert.equal(safeRelativePath('Trips/2026/Beach photo.jpg'), 'Trips/2026/Beach photo.jpg');
  assert.equal(safeRelativePath('../../etc/passwd'), 'etc/passwd');
  assert.equal(safeRelativePath('C:\\Users\\Ashok\\Desktop\\notes.txt'), 'Users/Ashok/Desktop/notes.txt');
  assert.equal(safeRelativePath(''), 'file');
});

test('resumable transfers assemble chunks, preserve folder paths and support Range', async (t) => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pocketbeam-chunks-'));
  const app = createPocketBeamServer({ host: '127.0.0.1', port: 0, dataDir: tempDir, maxFileBytes: 1024, chunkSize: 4 });
  const address = await app.listen();
  const base = `http://127.0.0.1:${address.port}`;
  const headers = { Authorization: `Bearer ${app.token}` };
  t.after(async () => {
    await app.close();
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  const denied = await fetch(`${base}/api/transfers`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'file.txt', size: 6 }) });
  assert.equal(denied.status, 401);

  const created = await fetch(`${base}/api/transfers`, {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'photo.jpg', relativePath: 'Album/2026/photo.jpg', size: 6, mimeType: 'image/jpeg', lastModified: 123 }),
  });
  assert.equal(created.status, 201);
  const transfer = (await created.json()).transfer;
  assert.equal(transfer.totalChunks, 2);
  assert.deepEqual(transfer.uploadedChunks, []);

  const firstChunk = await fetch(`${base}/api/transfers/${transfer.id}/chunks/0`, { method: 'PUT', headers, body: Buffer.from('abcd') });
  assert.equal(firstChunk.status, 200);
  const duplicateChunk = await fetch(`${base}/api/transfers/${transfer.id}/chunks/0`, { method: 'PUT', headers, body: Buffer.from('abcd') });
  assert.equal(duplicateChunk.status, 200);
  assert.equal((await duplicateChunk.json()).alreadyExists, true);

  const missing = await fetch(`${base}/api/transfers/${transfer.id}/complete`, { method: 'POST', headers });
  assert.equal(missing.status, 409);
  assert.deepEqual((await missing.json()).missingChunks, [1]);

  const outOfRange = await fetch(`${base}/api/transfers/${transfer.id}/chunks/2`, { method: 'PUT', headers, body: Buffer.from('x') });
  assert.equal(outOfRange.status, 400);

  const secondChunk = await fetch(`${base}/api/transfers/${transfer.id}/chunks/1`, { method: 'PUT', headers, body: Buffer.from('ef') });
  assert.equal(secondChunk.status, 200);

  const state = await fetch(`${base}/api/transfers/${transfer.id}`, { headers });
  assert.deepEqual((await state.json()).transfer.uploadedChunks, [0, 1]);

  const completed = await fetch(`${base}/api/transfers/${transfer.id}/complete`, { method: 'POST', headers });
  assert.equal(completed.status, 201);
  const file = (await completed.json()).file;
  assert.equal(file.relativePath, 'Album/2026/photo.jpg');
  assert.equal(file.size, 6);
  assert.equal(file.sha256, 'bef57ec7f53a6d40beb640a780a639c83bc29ac8a9816f1fc6c5c6dcd93c4721');

  const range = await fetch(`${base}/api/files/${file.id}/content?key=${encodeURIComponent(app.token)}`, { headers: { Range: 'bytes=1-4' } });
  assert.equal(range.status, 206);
  assert.equal(await range.text(), 'bcde');
  const pending = await fetch(`${base}/api/transfers`, { headers });
  assert.deepEqual((await pending.json()).transfers, []);
});

test('transfer cancellation removes partial chunks and stale sessions expire', async (t) => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pocketbeam-cancel-'));
  const app = createPocketBeamServer({ host: '127.0.0.1', port: 0, dataDir: tempDir, maxFileBytes: 1024, chunkSize: 4, transferTtlMs: 80 });
  const address = await app.listen();
  const base = `http://127.0.0.1:${address.port}`;
  const headers = { Authorization: `Bearer ${app.token}` };
  t.after(async () => {
    await app.close();
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  const create = async (name) => {
    const response = await fetch(`${base}/api/transfers`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ name, size: 4 }) });
    return (await response.json()).transfer;
  };
  const cancelled = await create('cancel.bin');
  await fetch(`${base}/api/transfers/${cancelled.id}/chunks/0`, { method: 'PUT', headers, body: Buffer.from('data') });
  const remove = await fetch(`${base}/api/transfers/${cancelled.id}`, { method: 'DELETE', headers });
  assert.equal(remove.status, 200);
  const afterCancel = await fetch(`${base}/api/transfers/${cancelled.id}`, { headers });
  assert.equal(afterCancel.status, 404);

  const stale = await create('stale.bin');
  await new Promise((resolve) => setTimeout(resolve, 110));
  const list = await fetch(`${base}/api/transfers`, { headers });
  assert.deepEqual((await list.json()).transfers, []);
  const staleState = await fetch(`${base}/api/transfers/${stale.id}`, { headers });
  assert.equal(staleState.status, 404);
});

test('presence, SSE events and shared clipboard work with session authentication', async (t) => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pocketbeam-live-'));
  const app = createPocketBeamServer({ host: '127.0.0.1', port: 0, dataDir: tempDir, presenceTtlMs: 120 });
  const address = await app.listen();
  const base = `http://127.0.0.1:${address.port}`;
  const headers = { Authorization: `Bearer ${app.token}`, 'Content-Type': 'application/json' };
  const controller = new AbortController();
  t.after(async () => {
    controller.abort();
    await app.close();
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  const denied = await fetch(`${base}/api/clipboard`);
  assert.equal(denied.status, 401);

  const stream = await fetch(`${base}/api/events?key=${encodeURIComponent(app.token)}`, { signal: controller.signal });
  assert.equal(stream.status, 200);
  assert.match(stream.headers.get('content-type'), /text\/event-stream/);
  const reader = stream.body.getReader();
  const ready = await reader.read();
  assert.match(new TextDecoder().decode(ready.value), /event: ready/);

  const deviceId = 'device-ashok-01';
  const presence = await fetch(`${base}/api/presence`, { method: 'POST', headers, body: JSON.stringify({ deviceId, name: 'Galaxy F14', kind: 'mobile' }) });
  assert.equal(presence.status, 200);
  const devices = (await presence.json()).devices;
  assert.equal(devices.length, 1);
  assert.equal(devices[0].name, 'Galaxy F14');
  const live = await reader.read();
  assert.match(new TextDecoder().decode(live.value), /Galaxy F14/);

  const pushed = await fetch(`${base}/api/clipboard`, { method: 'POST', headers, body: JSON.stringify({ text: 'termux-open-url https://example.com', deviceId, deviceName: 'Galaxy F14' }) });
  assert.equal(pushed.status, 201);
  const clipboard = (await pushed.json()).clipboard;
  assert.equal(clipboard.text, 'termux-open-url https://example.com');
  const liveClipboard = await reader.read();
  assert.match(new TextDecoder().decode(liveClipboard.value), /clipboard/);

  const readClipboard = await fetch(`${base}/api/clipboard`, { headers });
  assert.equal((await readClipboard.json()).clipboard.text, 'termux-open-url https://example.com');
  const tooLarge = await fetch(`${base}/api/clipboard`, { method: 'POST', headers, body: JSON.stringify({ text: 'x'.repeat(13000), deviceId }) });
  assert.equal(tooLarge.status, 413);

  await new Promise((resolve) => setTimeout(resolve, 140));
  const expired = await fetch(`${base}/api/devices`, { headers: { Authorization: headers.Authorization } });
  assert.deepEqual((await expired.json()).devices, []);
});

test('formatBytes is readable', () => {
  assert.equal(formatBytes(1024), '1.0 KB');
  assert.equal(formatBytes(0), '0 B');
});

test('upload cap rejects a declared oversized body', async (t) => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pocketbeam-limit-'));
  const app = createPocketBeamServer({ host: '127.0.0.1', port: 0, dataDir: tempDir, maxFileBytes: 4 });
  const address = await app.listen();
  t.after(async () => {
    await app.close();
    await fs.rm(tempDir, { recursive: true, force: true });
  });
  const response = await fetch(`http://127.0.0.1:${address.port}/api/upload?name=too-big.bin`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${app.token}`, 'Content-Type': 'application/octet-stream' },
    body: Buffer.from('12345'),
  });
  assert.equal(response.status, 413);
});

test('default transfer limit is storage-bound rather than capped at 1 GiB', async (t) => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pocketbeam-unlimited-'));
  const app = createPocketBeamServer({ host: '127.0.0.1', port: 0, dataDir: tempDir });
  const address = await app.listen();
  const base = `http://127.0.0.1:${address.port}`;
  const headers = { Authorization: `Bearer ${app.token}` };
  t.after(async () => {
    await app.close();
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  const session = await fetch(`${base}/api/session`, { headers });
  assert.equal(session.status, 200);
  const sessionPayload = await session.json();
  assert.equal(sessionPayload.maxFileBytes, null);
  assert.equal(sessionPayload.unlimitedFileSize, true);
  assert.ok(sessionPayload.availableStorageBytes === null || sessionPayload.availableStorageBytes > 0);

  const declaredSize = 1024 * 1024 * 1024 + 1;
  const created = await fetch(`${base}/api/transfers`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'over-one-gib.bin', size: declaredSize }),
  });
  assert.equal(created.status, 201);
  assert.equal((await created.json()).transfer.size, declaredSize);
});

test('file and folder inputs remain separate and unsupported folder selection is not flattened', async () => {
  const html = await fs.readFile(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
  const client = await fs.readFile(path.join(__dirname, '..', 'public', 'app.js'), 'utf8');
  assert.match(html, /id="fileInput" type="file" multiple/);
  assert.match(html, /id="folderInput" type="file" webkitdirectory directory multiple/);
  assert.match(html, /id="browseFilesButton"/);
  assert.match(html, /id="browseFolderButton"/);
  assert.match(client, /browseFilesButton[^\n]*fileInput\.click\(\)/);
  assert.match(client, /browseFolderButton[^\n]*chooseFolder\(\)/);
  assert.match(client, /folderInput\.addEventListener\('change',\s*\(\)\s*=>\s*handleFolderSelection\(folderInput\.files\)\)/);
  assert.match(client, /webkitRelativePath/);
  assert.match(client, /files\.some\(\(file\)\s*=>\s*!file\.webkitRelativePath\)/);
  assert.match(client, /This browser can.t choose folders/i);
});

test('large resumable assembly handles more than one disk-flush batch', async (t) => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pocketbeam-large-assemble-'));
  const app = createPocketBeamServer({ host: '127.0.0.1', port: 0, dataDir: tempDir, maxFileBytes: Infinity, chunkSize: 4 });
  const address = await app.listen();
  const base = `http://127.0.0.1:${address.port}`;
  const headers = { Authorization: `Bearer ${app.token}` };
  t.after(async () => {
    await app.close();
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  const content = Buffer.from(Array.from({ length: 80 }, (_, index) => 32 + (index % 80)));
  const created = await fetch(`${base}/api/transfers`, {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'multi-batch.bin', size: content.length }),
  });
  assert.equal(created.status, 201);
  const transfer = (await created.json()).transfer;
  for (let index = 0; index < transfer.totalChunks; index += 1) {
    const part = content.subarray(index * 4, Math.min(content.length, (index + 1) * 4));
    const uploaded = await fetch(`${base}/api/transfers/${transfer.id}/chunks/${index}`, { method: 'PUT', headers, body: part });
    assert.equal(uploaded.status, 200);
  }

  const completed = await fetch(`${base}/api/transfers/${transfer.id}/complete`, { method: 'POST', headers });
  assert.equal(completed.status, 201);
  const file = (await completed.json()).file;
  const download = await fetch(`${base}/api/files/${file.id}/content?key=${encodeURIComponent(app.token)}`);
  assert.deepEqual(Buffer.from(await download.arrayBuffer()), content);
  await assert.rejects(fs.access(path.join(tempDir, 'transfers', transfer.id)));
});
