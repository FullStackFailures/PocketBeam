'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs/promises');
const { createPocketBeamServer, getLanAddresses, safeFilename, safeRelativePath, safeMime, parseByteRange, formatBytes, writeJsonAtomic } = require('../server');

test('filename and MIME sanitizers reject unsafe input', () => {
  assert.equal(safeFilename('../../hello?.txt'), 'hello_.txt');
  assert.equal(safeFilename(''), 'file');
  assert.equal(safeMime('IMAGE/PNG; charset=utf-8'), 'image/png');
  assert.equal(safeMime('nonsense'), 'application/octet-stream');
});

test('atomic JSON writes retry transient Windows rename locks and leave valid JSON', async (t) => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pocketbeam-json-retry-'));
  const target = path.join(tempDir, 'manifest.json');
  let attempts = 0;
  const io = {
    open: (...args) => fs.open(...args),
    rm: (...args) => fs.rm(...args),
    rename: async (...args) => {
      attempts += 1;
      if (attempts < 3) throw Object.assign(new Error('The process cannot access the file.'), { code: 'EPERM' });
      return fs.rename(...args);
    },
  };
  t.after(() => fs.rm(tempDir, { recursive: true, force: true }));

  await writeJsonAtomic(target, { id: 'transfer-1', updatedAt: '2026-12-14T12:00:00.000Z' }, io);
  assert.equal(attempts, 3);
  assert.deepEqual(JSON.parse(await fs.readFile(target, 'utf8')), {
    id: 'transfer-1', updatedAt: '2026-12-14T12:00:00.000Z',
  });
  assert.deepEqual((await fs.readdir(tempDir)).sort(), ['manifest.json']);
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
    { name: 'vEthernet (WSL)', address: '192.168.1.10' },
    { name: 'DockerNAT', address: '172.20.0.1' },
  ]);
});

test('PocketBeam binds all IPv4 interfaces by default for local-network clients', () => {
  const app = createPocketBeamServer();
  assert.equal(app.host, '0.0.0.0');
});

test('each server start creates a fresh session ID and session key', async (t) => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pocketbeam-session-'));
  const first = createPocketBeamServer({ host: '127.0.0.1', port: 0, dataDir: tempDir });
  const firstAddress = await first.listen();
  const firstResponse = await fetch(`http://127.0.0.1:${firstAddress.port}/api/session`, {
    headers: { Authorization: `Bearer ${first.token}` },
  });
  const firstSession = await firstResponse.json();
  await first.close();

  const second = createPocketBeamServer({ host: '127.0.0.1', port: 0, dataDir: tempDir });
  const secondAddress = await second.listen();
  t.after(async () => {
    await second.close();
    await fs.rm(tempDir, { recursive: true, force: true });
  });
  const secondResponse = await fetch(`http://127.0.0.1:${secondAddress.port}/api/session`, {
    headers: { Authorization: `Bearer ${second.token}` },
  });
  const secondSession = await secondResponse.json();

  assert.notEqual(first.token, second.token);
  assert.notEqual(first.sessionId, second.sessionId);
  assert.equal(firstSession.sessionId, first.sessionId);
  assert.equal(secondSession.sessionId, second.sessionId);
  const staleKey = await fetch(`http://127.0.0.1:${secondAddress.port}/api/session`, {
    headers: { Authorization: `Bearer ${first.token}` },
  });
  assert.equal(staleKey.status, 401);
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

  // Retrying completion after the first response was lost must not duplicate
  // the library entry or report a misleading missing-transfer error.
  const duplicateCompletion = await fetch(`${base}/api/transfers/${transfer.id}/complete`, { method: 'POST', headers });
  assert.equal(duplicateCompletion.status, 200);
  const duplicatePayload = await duplicateCompletion.json();
  assert.equal(duplicatePayload.alreadyCompleted, true);
  assert.equal(duplicatePayload.file.id, file.id);
  const onlyOneFile = await fetch(`${base}/api/files`, { headers });
  assert.equal((await onlyOneFile.json()).files.length, 1);

  const range = await fetch(`${base}/api/files/${file.id}/content?key=${encodeURIComponent(app.token)}`, { headers: { Range: 'bytes=1-4' } });
  assert.equal(range.status, 206);
  assert.equal(await range.text(), 'bcde');
  const pending = await fetch(`${base}/api/transfers`, { headers });
  assert.deepEqual((await pending.json()).transfers, []);
});

test('parallel chunks serialize updates to a shared transfer manifest', async (t) => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pocketbeam-parallel-manifest-'));
  const app = createPocketBeamServer({ host: '127.0.0.1', port: 0, dataDir: tempDir, chunkSize: 1024 });
  const address = await app.listen();
  const base = `http://127.0.0.1:${address.port}`;
  const headers = { Authorization: `Bearer ${app.token}` };
  t.after(async () => {
    await app.close();
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  const chunkCount = 24;
  const created = await fetch(`${base}/api/transfers`, {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'parallel.bin', size: chunkCount * 1024 }),
  });
  assert.equal(created.status, 201);
  const transfer = (await created.json()).transfer;
  const results = await Promise.all(Array.from({ length: chunkCount }, (_, index) => fetch(
    `${base}/api/transfers/${transfer.id}/chunks/${index}`,
    { method: 'PUT', headers, body: Buffer.alloc(1024, index) },
  )));
  assert.ok(results.every((response) => response.status === 200));

  const state = await fetch(`${base}/api/transfers/${transfer.id}`, { headers });
  assert.deepEqual((await state.json()).transfer.uploadedChunks, Array.from({ length: chunkCount }, (_, index) => index));
});

test('in-flight chunk writes stay invisible to transfer scans until atomically complete', async (t) => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pocketbeam-atomic-chunks-'));
  const app = createPocketBeamServer({ host: '127.0.0.1', port: 0, dataDir: tempDir, chunkSize: 4 });
  const address = await app.listen();
  const base = `http://127.0.0.1:${address.port}`;
  const headers = { Authorization: `Bearer ${app.token}` };
  t.after(async () => {
    await app.close();
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  const created = await fetch(`${base}/api/transfers`, {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'slow.bin', size: 4 }),
  });
  const transfer = (await created.json()).transfer;

  let request;
  const pendingUpload = new Promise((resolve, reject) => {
    request = http.request(`${base}/api/transfers/${transfer.id}/chunks/0`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${app.token}`, 'Content-Type': 'application/octet-stream' },
    }, (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('end', () => resolve({ status: response.statusCode, body: Buffer.concat(chunks).toString('utf8') }));
    });
    request.on('error', reject);
  });
  request.write(Buffer.from('ab'));
  await new Promise((resolve) => setTimeout(resolve, 30));

  const duringUpload = await fetch(`${base}/api/transfers/${transfer.id}`, { headers });
  assert.equal(duringUpload.status, 200);
  assert.deepEqual((await duringUpload.json()).transfer.uploadedChunks, []);

  request.end(Buffer.from('cd'));
  const uploaded = await pendingUpload;
  assert.equal(uploaded.status, 200);
  const afterUpload = await fetch(`${base}/api/transfers/${transfer.id}`, { headers });
  assert.deepEqual((await afterUpload.json()).transfer.uploadedChunks, [0]);
});

test('cancelling a transfer waits for accepted chunk writes and blocks later writes', async (t) => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pocketbeam-cancel-race-'));
  const app = createPocketBeamServer({ host: '127.0.0.1', port: 0, dataDir: tempDir, chunkSize: 4 });
  const address = await app.listen();
  const base = `http://127.0.0.1:${address.port}`;
  const headers = { Authorization: `Bearer ${app.token}` };
  t.after(async () => {
    await app.close();
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  const created = await fetch(`${base}/api/transfers`, {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'cancel-race.bin', size: 4 }),
  });
  const transfer = (await created.json()).transfer;
  const chunksDir = path.join(tempDir, 'transfers', transfer.id, 'chunks');

  let request;
  const pendingUpload = new Promise((resolve, reject) => {
    request = http.request(`${base}/api/transfers/${transfer.id}/chunks/0`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${app.token}`, 'Content-Type': 'application/octet-stream' },
    }, (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('end', () => resolve({ status: response.statusCode, body: Buffer.concat(chunks).toString('utf8') }));
    });
    request.on('error', reject);
  });
  request.write(Buffer.from('ab'));
  let staged = false;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const entries = await fs.readdir(chunksDir);
    if (entries.some((name) => name.endsWith('.uploading'))) { staged = true; break; }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.equal(staged, true, 'chunk upload should be staged before cancellation starts');

  const deletion = fetch(`${base}/api/transfers/${transfer.id}`, { method: 'DELETE', headers });
  await new Promise((resolve) => setTimeout(resolve, 25));
  request.end(Buffer.from('cd'));
  const [uploaded, deleted] = await Promise.all([pendingUpload, deletion]);
  assert.equal(uploaded.status, 200);
  assert.equal(deleted.status, 200);

  const laterChunk = await fetch(`${base}/api/transfers/${transfer.id}/chunks/0`, {
    method: 'PUT', headers, body: Buffer.from('abcd'),
  });
  assert.equal(laterChunk.status, 404);
  const state = await fetch(`${base}/api/transfers/${transfer.id}`, { headers });
  assert.equal(state.status, 404);
});

test('an aborted chunk can be reselected and uploaded again without stale partial chunks', async (t) => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pocketbeam-aborted-chunk-'));
  const app = createPocketBeamServer({ host: '127.0.0.1', port: 0, dataDir: tempDir, chunkSize: 4 });
  const address = await app.listen();
  const base = `http://127.0.0.1:${address.port}`;
  const headers = { Authorization: `Bearer ${app.token}` };
  t.after(async () => {
    await app.close();
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  const created = await fetch(`${base}/api/transfers`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'resume.bin', size: 4 }),
  });
  const transfer = (await created.json()).transfer;

  const aborted = new Promise((resolve) => {
    const request = http.request(`${base}/api/transfers/${transfer.id}/chunks/0`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${app.token}`, 'Content-Type': 'application/octet-stream' },
    });
    request.on('error', resolve);
    request.write(Buffer.from('ab'));
    setTimeout(() => request.destroy(), 30);
  });
  await aborted;

  const afterAbort = await fetch(`${base}/api/transfers/${transfer.id}`, { headers });
  assert.equal(afterAbort.status, 200);
  assert.deepEqual((await afterAbort.json()).transfer.uploadedChunks, []);

  const resumed = await fetch(`${base}/api/transfers/${transfer.id}/chunks/0`, {
    method: 'PUT', headers, body: Buffer.from('abcd'),
  });
  assert.equal(resumed.status, 200);
  const state = await fetch(`${base}/api/transfers/${transfer.id}`, { headers });
  assert.deepEqual((await state.json()).transfer.uploadedChunks, [0]);

  const complete = await fetch(`${base}/api/transfers/${transfer.id}/complete`, { method: 'POST', headers });
  assert.equal(complete.status, 201);
  const file = (await complete.json()).file;
  const content = await fetch(`${base}/api/files/${file.id}/content?key=${encodeURIComponent(app.token)}`);
  assert.equal(await content.text(), 'abcd');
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

test('presence identifies the localhost owner and numbers connected devices in join order', async (t) => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pocketbeam-roles-'));
  const app = createPocketBeamServer({
    host: '127.0.0.1', port: 0, dataDir: tempDir,
    isLocalHostRequest: (req) => req.headers['x-test-local-host'] === '1',
  });
  const address = await app.listen();
  const base = `http://127.0.0.1:${address.port}`;
  const headers = { Authorization: `Bearer ${app.token}`, 'Content-Type': 'application/json' };
  t.after(async () => {
    await app.close();
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  const presence = async (deviceId, name, isOwner = false) => {
    const response = await fetch(`${base}/api/presence`, {
      method: 'POST',
      headers: { ...headers, ...(isOwner ? { 'x-test-local-host': '1' } : {}) },
      body: JSON.stringify({ deviceId, name, kind: 'desktop' }),
    });
    assert.equal(response.status, 200);
    return response.json();
  };

  const firstPeer = await presence('peer-1', 'Galaxy');
  assert.equal(firstPeer.devices[0].roleLabel, 'Connected device 1');
  const secondPeer = await presence('peer-2', 'Oppo');
  assert.equal(secondPeer.devices[1].roleLabel, 'Connected device 2');
  const owner = await presence('host-1', 'Dell', true);

  assert.equal(owner.ownerDeviceId, 'host-1');
  assert.equal(owner.devices[0].deviceId, 'host-1');
  assert.equal(owner.devices[0].roleLabel, 'Owner of this session');
  assert.deepEqual(owner.devices.slice(1).map((device) => device.roleLabel), ['Connected device 1', 'Connected device 2']);

  const attemptedClaim = await presence('peer-3', 'Another local tab');
  assert.notEqual(attemptedClaim.ownerDeviceId, 'peer-3');
  assert.equal(attemptedClaim.devices.at(-1).role, 'connected');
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

test('assembly resumes from a durable checkpoint without re-uploading reclaimed chunks', async (t) => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pocketbeam-assembly-resume-'));
  const app = createPocketBeamServer({ host: '127.0.0.1', port: 0, dataDir: tempDir, chunkSize: 4 });
  const address = await app.listen();
  const base = `http://127.0.0.1:${address.port}`;
  const headers = { Authorization: `Bearer ${app.token}` };
  t.after(async () => {
    await app.close();
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  const content = Buffer.from('PocketBeam assembly checkpoint recovery keeps the transfer consistent.');
  const created = await fetch(`${base}/api/transfers`, {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'checkpoint.bin', size: content.length }),
  });
  const transfer = (await created.json()).transfer;
  assert.ok(transfer.totalChunks > 16);

  const transferDir = path.join(tempDir, 'transfers', transfer.id);
  const chunksDir = path.join(transferDir, 'chunks');
  for (let index = 16; index < transfer.totalChunks; index += 1) {
    const part = content.subarray(index * transfer.chunkSize, Math.min(content.length, (index + 1) * transfer.chunkSize));
    await fs.writeFile(path.join(chunksDir, `${index}.part`), part);
  }
  // Simulate a process stop after the first 16-chunk checkpoint. The temp file
  // includes stray uncommitted bytes, which completion must truncate safely.
  await fs.writeFile(path.join(transferDir, 'assembled.tmp'), Buffer.concat([content.subarray(0, 64), Buffer.from('uncommitted')]));
  const manifestPath = path.join(transferDir, 'manifest.json');
  const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
  manifest.assembly = { completedChunks: 16, fileId: '11111111-1111-4111-8111-111111111111' };
  manifest.updatedAt = new Date().toISOString();
  await fs.writeFile(manifestPath, JSON.stringify(manifest));

  const stateResponse = await fetch(`${base}/api/transfers/${transfer.id}`, { headers });
  assert.equal(stateResponse.status, 200);
  assert.deepEqual((await stateResponse.json()).transfer.uploadedChunks, Array.from({ length: transfer.totalChunks }, (_, index) => index));

  const completed = await fetch(`${base}/api/transfers/${transfer.id}/complete`, { method: 'POST', headers });
  assert.equal(completed.status, 201);
  const file = (await completed.json()).file;
  const downloaded = await fetch(`${base}/api/files/${file.id}/content?key=${encodeURIComponent(app.token)}`);
  assert.deepEqual(Buffer.from(await downloaded.arrayBuffer()), content);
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
