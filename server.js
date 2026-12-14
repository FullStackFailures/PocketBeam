'use strict';

const http = require('node:http');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { spawn, spawnSync } = require('node:child_process');

const APP_NAME = 'PocketBeam';
const VERSION = '3.2.2';
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const DEFAULT_PORT = Number.parseInt(process.env.PORT || '8787', 10);
// Zero (the default) means no application-imposed per-file cap. Real limits
// are imposed by free storage, the filesystem and JavaScript's safe integer.
// Set MAX_FILE_MB to a positive integer to opt into a configurable cap.
const MAX_MB_INPUT = Number.parseInt(process.env.MAX_FILE_MB || '0', 10);
const DEFAULT_MAX_MB = Number.isFinite(MAX_MB_INPUT) && MAX_MB_INPUT > 0
  ? Math.min(MAX_MB_INPUT, Math.floor(Number.MAX_SAFE_INTEGER / (1024 * 1024)))
  : 0;
const MAX_FILE_BYTES = DEFAULT_MAX_MB > 0 ? DEFAULT_MAX_MB * 1024 * 1024 : Infinity;
const DEFAULT_CHUNK_SIZE = 4 * 1024 * 1024;
const DEFAULT_TRANSFER_TTL_MS = 24 * 60 * 60 * 1000;
const DEFAULT_PRESENCE_TTL_MS = 45 * 1000;
const jsonWriteLocks = new Map();
function directoryHasFiles(directory) {
  try {
    return fs.readdirSync(directory).some((name) => !name.startsWith('.'));
  } catch {
    return false;
  }
}

function hasLegacyUserDataAt(directory) {
  return ['files', 'metadata', 'notes', 'transfers'].some((name) => directoryHasFiles(path.join(directory, name)));
}

function getDefaultDataDir() {
  if (process.env.POCKETBEAM_DATA_DIR) return path.resolve(process.env.POCKETBEAM_DATA_DIR);

  // Store data beside the directory from which PocketBeam was launched.
  // Official launchers set their working directory to the extracted project.
  const preferred = path.resolve(process.cwd(), 'data');
  if (!directoryHasFiles(preferred)) {
    const legacyCandidates = [
      path.join(ROOT, 'data'),
      process.platform === 'win32' ? path.join(process.env.LOCALAPPDATA || os.homedir(), 'PocketBeam', 'data') : null,
      process.platform === 'darwin' ? path.join(os.homedir(), 'Library', 'Application Support', 'PocketBeam', 'data') : null,
      process.platform !== 'win32' && process.platform !== 'darwin' && process.env.TERMUX_VERSION
        ? path.join(os.homedir(), 'storage', 'shared', 'PocketBeam', 'data') : null,
      process.platform !== 'win32' && process.platform !== 'darwin' && !process.env.TERMUX_VERSION
        ? path.join(process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share'), 'pocketbeam', 'data') : null,
    ].filter(Boolean);
    const legacy = legacyCandidates.find((candidate) =>
      path.resolve(candidate) !== preferred && hasLegacyUserDataAt(candidate));
    if (legacy) {
      fs.mkdirSync(preferred, { recursive: true });
      for (const name of ['files', 'metadata', 'notes', 'transfers']) {
        const source = path.join(legacy, name);
        if (fs.existsSync(source)) {
          fs.cpSync(source, path.join(preferred, name), { recursive: true, force: false, errorOnExist: false });
        }
      }
      console.warn(`[PocketBeam] Existing library copied from ${legacy} to ${preferred}. The original data was kept as a backup.`);
    }
  }
  return preferred;
}

const DATA_DIR = getDefaultDataDir();
const FILES_DIR = path.join(DATA_DIR, 'files');
const META_DIR = path.join(DATA_DIR, 'metadata');
const NOTES_DIR = path.join(DATA_DIR, 'notes');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const INLINE_TYPES = new Set([
  'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif',
  'video/mp4', 'video/webm', 'audio/mpeg', 'audio/mp4', 'audio/ogg',
  'application/pdf', 'text/plain',
]);

function json(res, status, payload) {
  const body = Buffer.from(JSON.stringify(payload));
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function setSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
}

function safeFilename(input) {
  let name = String(input || 'file').replace(/\\/g, '/').split('/').pop();
  name = name.replace(/[\x00-\x1f\x7f]/g, '').replace(/[<>:"|?*]/g, '_').trim();
  if (!name || name === '.' || name === '..') name = 'file';
  return [...name].slice(0, 180).join('');
}

function safeRelativePath(input) {
  let value = String(input || '').replace(/\\/g, '/').replace(/\0/g, '');
  value = value.replace(/^[A-Za-z]:\//, '').replace(/^\/+/, '');
  const segments = value.split('/').filter((segment) => segment && segment !== '.' && segment !== '..');
  const safe = segments.map((segment) => safeFilename(segment)).filter(Boolean).slice(-16);
  return safe.join('/') || 'file';
}

function safeDeviceName(input) {
  const name = String(input || 'Device').replace(/[\x00-\x1f\x7f<>]/g, '').trim();
  return [...(name || 'Device')].slice(0, 36).join('');
}

function openBrowser(url) {
  let command;
  let args;
  if (process.platform === 'win32') {
    command = 'cmd.exe';
    args = ['/c', 'start', '', url];
  } else if (process.platform === 'darwin') {
    command = 'open';
    args = [url];
  } else {
    command = 'xdg-open';
    args = [url];
  }

  const child = spawn(command, args, { detached: true, stdio: 'ignore', windowsHide: true });
  child.on('error', () => {
    // Browser launch is a convenience; the local URL remains available in the terminal.
  });
  child.unref();
}

function safeMime(input) {
  const mime = String(input || 'application/octet-stream').split(';')[0].trim().toLowerCase();
  return /^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/.test(mime)
    ? mime
    : 'application/octet-stream';
}

function safeId(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || ''));
}

function constantTimeEqual(a, b) {
  const left = Buffer.from(String(a || ''));
  const right = Buffer.from(String(b || ''));
  return left.length === right.length && left.length > 0 && crypto.timingSafeEqual(left, right);
}

function getLanAddresses(networkInterfaces = os.networkInterfaces()) {
  const found = [];
  const adapterPriority = (name) => {
    const value = String(name || '').toLowerCase();
    if (/(virtual|vethernet|hyper-v|vmware|virtualbox|host-only|docker|container|wsl|bridge|vpn|tailscale|zerotier|tun|tap|utun|wireguard|bluetooth|isatap|teredo)/i.test(value)) return 50;
    if (/(^|[^a-z])(wi-?fi|wlan|wireless)([^a-z]|$)/i.test(value) || /^wl/i.test(value)) return 0;
    if (/(ethernet|^eth\d*$|^en[opsd]\d+|^en\d+$)/i.test(value)) return 1;
    if (/(usb|rndis)/i.test(value)) return 2;
    return 10;
  };
  const addressPriority = (address) => {
    const octets = address.split('.').map(Number);
    if (octets[0] === 192 && octets[1] === 168) return 0;
    if (octets[0] === 10) return 1;
    if (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) return 2;
    return 3;
  };

  for (const [name, entries] of Object.entries(networkInterfaces || {})) {
    for (const entry of entries || []) {
      if (!entry || entry.internal || (entry.family !== 'IPv4' && entry.family !== 4)) continue;
      const address = String(entry.address || '');
      if (!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(address)) continue;
      const firstOctet = Number(address.split('.')[0]);
      if (address.startsWith('127.') || address.startsWith('169.254.') || firstOctet === 0 || (firstOctet >= 224 && firstOctet <= 239)) continue;
      found.push({ name, address, adapterPriority: adapterPriority(name), addressPriority: addressPriority(address) });
    }
  }

  found.sort((a, b) =>
    a.adapterPriority - b.adapterPriority ||
    a.addressPriority - b.addressPriority ||
    a.name.localeCompare(b.name) ||
    a.address.localeCompare(b.address)
  );
  return found.map(({ name, address }) => ({ name, address }));
}

async function readJson(filePath) {
  try {
    return JSON.parse(await fsp.readFile(filePath, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

async function renameWithRetry(sourcePath, destinationPath, io = fsp) {
  const retryable = new Set(['EPERM', 'EACCES', 'EBUSY']);
  const maxAttempts = process.platform === 'win32' ? 7 : 4;
  let lastError;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      await io.rename(sourcePath, destinationPath);
      return;
    } catch (error) {
      lastError = error;
      if (!retryable.has(error.code) || attempt === maxAttempts - 1) throw error;
      await new Promise((resolve) => setTimeout(resolve, Math.min(25 * (2 ** attempt), 250)));
    }
  }
  throw lastError;
}

async function writeJsonAtomic(filePath, value, io = fsp) {
  const lockKey = path.resolve(filePath);
  const previous = jsonWriteLocks.get(lockKey) || Promise.resolve();
  let release;
  const current = new Promise((resolve) => { release = resolve; });
  jsonWriteLocks.set(lockKey, current);
  await previous.catch(() => {});

  const tempPath = `${filePath}.${crypto.randomBytes(8).toString('hex')}.tmp`;
  try {
    const handle = await io.open(tempPath, 'wx', 0o600);
    try {
      await handle.writeFile(JSON.stringify(value, null, 2));
      await handle.sync();
    } finally {
      await handle.close();
    }
    await renameWithRetry(tempPath, filePath, io);
  } finally {
    await io.rm(tempPath, { force: true }).catch(() => {});
    release();
    if (jsonWriteLocks.get(lockKey) === current) jsonWriteLocks.delete(lockKey);
  }
}

function parseByteRange(header, size) {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match || (!match[1] && !match[2])) return { invalid: true };
  let start;
  let end;
  if (!match[1]) {
    const suffixLength = Number(match[2]);
    if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) return { invalid: true };
    start = Math.max(0, size - suffixLength);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] ? Number(match[2]) : size - 1;
  }
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start >= size || end < start) {
    return { invalid: true };
  }
  return { start, end: Math.min(end, size - 1) };
}

async function sendFileContent(req, res, filePath, item, inline) {
  let stat;
  try {
    stat = await fsp.stat(filePath);
  } catch (error) {
    if (error.code === 'ENOENT') return json(res, 404, { error: 'File not found.' });
    throw error;
  }
  const type = safeMime(item.mimeType);
  const canInline = inline && INLINE_TYPES.has(type);
  const asciiName = safeFilename(item.originalName).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'download';
  const disposition = canInline ? 'inline' : 'attachment';
  const encodedName = encodeURIComponent(item.originalName).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
  const headers = {
    'Content-Type': canInline ? type : 'application/octet-stream',
    'Content-Disposition': `${disposition}; filename="${asciiName}"; filename*=UTF-8''${encodedName}`,
    'Content-Length': stat.size,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  };
  const range = parseByteRange(req.headers.range, stat.size);
  if (range?.invalid) {
    res.writeHead(416, { 'Content-Range': `bytes */${stat.size}`, 'Cache-Control': 'no-store' });
    return res.end();
  }
  if (range) {
    headers['Content-Range'] = `bytes ${range.start}-${range.end}/${stat.size}`;
    headers['Content-Length'] = range.end - range.start + 1;
    res.writeHead(206, headers);
    if (req.method === 'HEAD') return res.end();
    return pipeline(fs.createReadStream(filePath, { start: range.start, end: range.end }), res);
  }
  res.writeHead(200, headers);
  if (req.method === 'HEAD') return res.end();
  return pipeline(fs.createReadStream(filePath), res);
}

function createPocketBeamServer(options = {}) {
  const port = options.port ?? DEFAULT_PORT;
  const host = options.host ?? '0.0.0.0';
  const token = options.token || crypto.randomBytes(24).toString('base64url');
  const sessionId = options.sessionId || crypto.randomUUID();
  const isLocalHostRequest = options.isLocalHostRequest || ((req) => {
    const address = String(req.socket?.remoteAddress || '').toLowerCase();
    const localAddress = String(req.socket?.localAddress || '').toLowerCase();
    return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1'
      || (address && localAddress && address === localAddress);
  });
  const dataDir = path.resolve(options.dataDir || DATA_DIR);
  const filesDir = path.join(dataDir, 'files');
  const metaDir = path.join(dataDir, 'metadata');
  const notesDir = path.join(dataDir, 'notes');
  const transfersDir = path.join(dataDir, 'transfers');
  const maxFileBytes = options.maxFileBytes ?? MAX_FILE_BYTES;
  const chunkSize = options.chunkSize ?? DEFAULT_CHUNK_SIZE;
  const transferTtlMs = options.transferTtlMs ?? DEFAULT_TRANSFER_TTL_MS;
  const presenceTtlMs = options.presenceTtlMs ?? DEFAULT_PRESENCE_TTL_MS;
  const startedAt = Date.now();
  const sseClients = new Set();
  const devices = new Map();
  const deviceNumbers = new Map();
  let nextDeviceNumber = 1;
  let ownerDeviceId = null;
  const chunkWriteLocks = new Map();
  const deletingTransfers = new Set();
  let clipboard = null;
  let server;
  let presenceSweep;

  async function ensureDirectories() {
    await Promise.all([
      fsp.mkdir(filesDir, { recursive: true, mode: 0o700 }),
      fsp.mkdir(metaDir, { recursive: true, mode: 0o700 }),
      fsp.mkdir(notesDir, { recursive: true, mode: 0o700 }),
      fsp.mkdir(transfersDir, { recursive: true, mode: 0o700 }),
    ]);
    await cleanupExpiredTransfers();
  }

  function emit(event, payload) {
    const packet = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const client of sseClients) {
      try { client.write(packet); } catch { sseClients.delete(client); }
    }
  }

  function pruneDevices() {
    const now = Date.now();
    let changed = false;
    for (const [id, device] of devices) {
      if (now - device.lastSeen > presenceTtlMs) {
        devices.delete(id);
        changed = true;
      }
    }
    if (changed) emit('devices', { devices: listDevices() });
    return changed;
  }

  function listDevices() {
    return Array.from(devices.values())
      .filter((device) => Date.now() - device.lastSeen <= presenceTtlMs)
      .sort((a, b) => {
        const aOwner = a.deviceId === ownerDeviceId;
        const bOwner = b.deviceId === ownerDeviceId;
        if (aOwner !== bOwner) return aOwner ? -1 : 1;
        return (deviceNumbers.get(a.deviceId) || Number.MAX_SAFE_INTEGER)
          - (deviceNumbers.get(b.deviceId) || Number.MAX_SAFE_INTEGER);
      })
      .map((device) => {
        const isOwner = device.deviceId === ownerDeviceId;
        const deviceNumber = isOwner ? null : (deviceNumbers.get(device.deviceId) || null);
        return {
          ...device,
          role: isOwner ? 'owner' : 'connected',
          deviceNumber,
          roleLabel: isOwner ? 'Owner of this session' : `Connected device ${deviceNumber || '—'}`,
        };
      });
  }

  async function withChunkWriteLock(key, operation) {
    const previous = chunkWriteLocks.get(key) || Promise.resolve();
    let release;
    const current = new Promise((resolve) => { release = resolve; });
    chunkWriteLocks.set(key, current);
    await previous.catch(() => {});
    try {
      return await operation();
    } finally {
      release();
      if (chunkWriteLocks.get(key) === current) chunkWriteLocks.delete(key);
    }
  }

  function authorized(req, url, allowQuery = false) {
    const header = req.headers.authorization || '';
    const headerToken = header.startsWith('Bearer ') ? header.slice(7) : '';
    const queryToken = allowQuery ? url.searchParams.get('key') : '';
    return constantTimeEqual(headerToken || queryToken, token);
  }

  async function getAllFilesFrom(dir) {
    const names = await fsp.readdir(dir).catch(() => []);
    const rows = [];
    for (const name of names) {
      if (!name.endsWith('.json')) continue;
      const item = await readJson(path.join(dir, name));
      if (item) rows.push(item);
    }
    return rows.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  async function getAllNotesFrom(dir) {
    const names = await fsp.readdir(dir).catch(() => []);
    const rows = [];
    for (const name of names) {
      if (!name.endsWith('.json')) continue;
      const item = await readJson(path.join(dir, name));
      if (item) rows.push(item);
    }
    return rows.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  async function getTransfer(id) {
    if (!safeId(id)) return null;
    const dir = path.join(transfersDir, id);
    const manifestPath = path.join(dir, 'manifest.json');
    const manifest = await readJson(manifestPath);
    if (!manifest) return null;
    if (Date.now() - new Date(manifest.updatedAt || manifest.createdAt).getTime() > transferTtlMs) {
      await fsp.rm(dir, { recursive: true, force: true });
      return null;
    }
    const chunksDir = path.join(dir, 'chunks');
    const uploaded = new Set();
    const assembly = manifest.assembly && typeof manifest.assembly === 'object' ? manifest.assembly : null;
    const assembledChunks = assembly?.completedChunks ?? 0;
    if (!Number.isSafeInteger(assembledChunks) || assembledChunks < 0 || assembledChunks > manifest.totalChunks) {
      throw Object.assign(new Error('The saved transfer assembly checkpoint is invalid.'), { statusCode: 500 });
    }
    if (assembledChunks > 0) {
      if (!safeId(assembly.fileId)) {
        throw Object.assign(new Error('The saved transfer assembly identifier is invalid.'), { statusCode: 500 });
      }
      const expectedBytes = Math.min(assembledChunks * manifest.chunkSize, manifest.size);
      const [temporaryStat, finalStat] = await Promise.all([
        fsp.stat(path.join(dir, 'assembled.tmp')).catch(() => null),
        fsp.stat(path.join(filesDir, `${assembly.fileId}.bin`)).catch(() => null),
      ]);
      const savedStat = [temporaryStat, finalStat]
        .find((candidate) => candidate?.isFile() && candidate.size >= expectedBytes);
      if (!savedStat) {
        throw Object.assign(new Error('The saved assembly checkpoint is missing its durable data file.'), { statusCode: 500 });
      }
      for (let index = 0; index < assembledChunks; index += 1) uploaded.add(index);
    }

    const entries = await fsp.readdir(chunksDir).catch(() => []);
    for (const entry of entries) {
      const match = /^(\d+)\.part$/.exec(entry);
      if (!match) continue;
      const index = Number(match[1]);
      if (!Number.isSafeInteger(index) || index < 0 || index >= manifest.totalChunks) continue;
      const expected = Math.min(manifest.chunkSize, manifest.size - index * manifest.chunkSize);
      const stat = await fsp.stat(path.join(chunksDir, entry)).catch(() => null);
      if (stat?.isFile() && stat.size === expected) uploaded.add(index);
      else await fsp.rm(path.join(chunksDir, entry), { force: true });
    }
    return { ...manifest, uploadedChunks: [...uploaded].sort((a, b) => a - b) };
  }

  async function cleanupExpiredTransfers() {
    const names = await fsp.readdir(transfersDir).catch(() => []);
    const now = Date.now();
    for (const name of names) {
      if (!safeId(name)) continue;
      const manifest = await readJson(path.join(transfersDir, name, 'manifest.json'));
      const timestamp = new Date(manifest?.updatedAt || manifest?.createdAt || 0).getTime();
      if (!manifest || !Number.isFinite(timestamp) || now - timestamp > transferTtlMs) {
        await fsp.rm(path.join(transfersDir, name), { recursive: true, force: true });
      }
    }
  }

  async function listTransfers() {
    await cleanupExpiredTransfers();
    const names = await fsp.readdir(transfersDir).catch(() => []);
    const rows = [];
    for (const name of names) {
      const transfer = await getTransfer(name);
      if (transfer) rows.push(transfer);
    }
    return rows.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  }

  function handleEvents(req, res) {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write(`event: ready\ndata: ${JSON.stringify({ version: VERSION, serverTime: new Date().toISOString() })}\n\n`);
    res.write(`event: devices\ndata: ${JSON.stringify({ devices: listDevices() })}\n\n`);
    if (clipboard) res.write(`event: clipboard\ndata: ${JSON.stringify({ clipboard })}\n\n`);
    sseClients.add(res);
    const keepAlive = setInterval(() => {
      if (!res.destroyed) res.write(': keepalive\n\n');
    }, 20000);
    keepAlive.unref?.();
    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
    res.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  }

  async function handleApi(req, res, url) {
    const pathname = url.pathname;

    if (pathname === '/api/health' && req.method === 'GET') {
      return json(res, 200, { ok: true, app: APP_NAME, version: VERSION });
    }

    if (pathname === '/api/events' && req.method === 'GET') {
      if (!authorized(req, url, true)) return json(res, 401, { error: 'This device is not paired.' });
      return handleEvents(req, res);
    }

    const queryAuthAllowed = /^\/api\/files\/[0-9a-f-]+\/content$/i.test(pathname);
    if (!authorized(req, url, queryAuthAllowed)) {
      return json(res, 401, { error: 'This device is not paired. Open the PocketBeam link or enter its session key.' });
    }

    if (pathname === '/api/session' && req.method === 'GET') {
      const [files, notes] = await Promise.all([getAllFilesFrom(metaDir), getAllNotesFrom(notesDir)]);
      const bytes = files.reduce((sum, item) => sum + (Number(item.size) || 0), 0);
      let availableStorageBytes = null;
      try {
        const storage = await fsp.statfs(dataDir);
        const available = Number(storage.bavail) * Number(storage.bsize);
        if (Number.isFinite(available) && available >= 0) availableStorageBytes = available;
      } catch {
        // Storage reporting is informational; transfers still work if statfs
        // is unavailable on a particular Android/Node filesystem.
      }
      return json(res, 200, {
        app: APP_NAME,
        version: VERSION,
        sessionId,
        ownerDeviceId,
        uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
        fileCount: files.length,
        noteCount: notes.length,
        storedBytes: bytes,
        maxFileBytes: Number.isFinite(maxFileBytes) ? maxFileBytes : null,
        unlimitedFileSize: !Number.isFinite(maxFileBytes),
        availableStorageBytes,
        chunkSize,
        localAddresses: getLanAddresses(),
        connectedDeviceCount: listDevices().length,
      });
    }

    if (pathname === '/api/files' && req.method === 'GET') {
      return json(res, 200, { files: await getAllFilesFrom(metaDir) });
    }

    if (pathname === '/api/transfers' && req.method === 'GET') {
      return json(res, 200, { transfers: await listTransfers() });
    }

    if (pathname === '/api/transfers' && req.method === 'POST') {
      const body = await readRequestJson(req, 24 * 1024);
      const size = Number(body.size);
      if (!Number.isSafeInteger(size) || size < 0) return json(res, 400, { error: 'A valid file size is required.' });
      if (Number.isFinite(maxFileBytes) && size > maxFileBytes) {
        return json(res, 413, { error: `File exceeds the ${formatBytes(maxFileBytes)} per-file limit.` });
      }
      const relativePath = safeRelativePath(body.relativePath || body.name);
      const originalName = safeFilename(body.name || relativePath.split('/').at(-1));
      const totalChunks = Math.ceil(size / chunkSize);
      const id = crypto.randomUUID();
      const transferDir = path.join(transfersDir, id);
      await fsp.mkdir(path.join(transferDir, 'chunks'), { recursive: true, mode: 0o700 });
      const now = new Date().toISOString();
      const manifest = {
        id,
        originalName,
        relativePath,
        mimeType: safeMime(body.mimeType),
        size,
        lastModified: Number.isFinite(Number(body.lastModified)) ? Number(body.lastModified) : 0,
        chunkSize,
        totalChunks,
        createdAt: now,
        updatedAt: now,
      };
      await writeJsonAtomic(path.join(transferDir, 'manifest.json'), manifest);
      return json(res, 201, { transfer: { ...manifest, uploadedChunks: [] } });
    }

    const transferChunkMatch = /^\/api\/transfers\/([0-9a-f-]+)\/chunks\/(\d+)$/i.exec(pathname);
    if (transferChunkMatch && req.method === 'PUT') {
      const [, id, indexText] = transferChunkMatch;
      const index = Number(indexText);
      if (!safeId(id) || !Number.isSafeInteger(index) || index < 0) {
        req.resume();
        return json(res, 400, { error: 'Invalid transfer or chunk identifier.' });
      }

      // Serialize duplicate writes for one chunk, but allow different chunks to
      // arrive concurrently. A chunk is staged under a unique temporary name
      // and only published as `.part` after its full byte count is verified.
      // GET /api/transfers only inspects `.part` files, so a status refresh can
      // never mistake an in-flight upload for a corrupt completed chunk.
      if (deletingTransfers.has(id)) {
        req.resume();
        return json(res, 404, { error: 'Transfer session is being cancelled.' });
      }
      return withChunkWriteLock(`${id}:${index}`, async () => {
        if (deletingTransfers.has(id)) {
          req.resume();
          return json(res, 404, { error: 'Transfer session is being cancelled.' });
        }
        const transfer = await getTransfer(id);
        if (!transfer) {
          req.resume();
          return json(res, 404, { error: 'Transfer session not found or expired.' });
        }
        if (index >= transfer.totalChunks) {
          req.resume();
          return json(res, 400, { error: 'Chunk index is outside this transfer.' });
        }
        if (index < (transfer.assembly?.completedChunks || 0)) {
          req.resume();
          return json(res, 200, { ok: true, alreadyExists: true, uploadedChunk: index });
        }
        const expectedBytes = Math.min(transfer.chunkSize, transfer.size - index * transfer.chunkSize);
        const chunksDir = path.join(transfersDir, id, 'chunks');
        const chunkPath = path.join(chunksDir, `${index}.part`);
        const tempPath = path.join(chunksDir, `.${index}.${crypto.randomUUID()}.uploading`);
        const existing = await fsp.stat(chunkPath).catch(() => null);
        if (existing?.isFile() && existing.size === expectedBytes) {
          req.resume();
          return json(res, 200, { ok: true, alreadyExists: true, uploadedChunk: index });
        }
        if (existing) await fsp.rm(chunkPath, { force: true });

        let received = 0;
        const limiter = new Transform({
          transform(chunk, encoding, callback) {
            received += chunk.length;
            if (received > expectedBytes) {
              const error = new Error('Chunk exceeds its expected size.');
              error.code = 'CHUNK_TOO_LARGE';
              return callback(error);
            }
            callback(null, chunk);
          },
        });
        try {
          await pipeline(req, limiter, fs.createWriteStream(tempPath, { flags: 'wx', mode: 0o600 }));
          if (received !== expectedBytes) {
            await fsp.rm(tempPath, { force: true });
            return json(res, 400, { error: `Chunk has ${received} bytes; expected ${expectedBytes}.` });
          }
          await fsp.rename(tempPath, chunkPath);
          const manifest = { ...transfer, uploadedChunks: undefined, updatedAt: new Date().toISOString() };
          delete manifest.uploadedChunks;
          await writeJsonAtomic(path.join(transfersDir, id, 'manifest.json'), manifest);
          return json(res, 200, { ok: true, uploadedChunk: index });
        } catch (error) {
          await fsp.rm(tempPath, { force: true }).catch(() => {});
          if (error.code === 'CHUNK_TOO_LARGE') return json(res, 413, { error: 'Chunk body is larger than expected.' });
          if (error.code === 'ECONNRESET' || error.code === 'ERR_STREAM_PREMATURE_CLOSE') return;
          throw error;
        }
      });
    }

    const transferIdMatch = /^\/api\/transfers\/([0-9a-f-]+)$/i.exec(pathname);
    if (transferIdMatch && req.method === 'GET') {
      const transfer = await getTransfer(transferIdMatch[1]);
      return transfer ? json(res, 200, { transfer }) : json(res, 404, { error: 'Transfer session not found or expired.' });
    }
    if (transferIdMatch && req.method === 'DELETE') {
      const id = transferIdMatch[1];
      if (deletingTransfers.has(id)) return json(res, 404, { error: 'Transfer session is already being cancelled.' });
      // Stop new chunk requests, wait for every accepted chunk writer to finish,
      // then remove the transfer while holding the completion lock. This avoids
      // a late PUT recreating files inside a transfer that was just cancelled.
      deletingTransfers.add(id);
      try {
        const activeChunkWrites = [...chunkWriteLocks.entries()]
          .filter(([key]) => key.startsWith(`${id}:`))
          .map(([, pending]) => pending);
        await Promise.all(activeChunkWrites);
        return await withChunkWriteLock(`complete:${id}`, async () => {
          const transfer = await getTransfer(id);
          if (!transfer) return json(res, 404, { error: 'Transfer session not found or expired.' });
          await fsp.rm(path.join(transfersDir, id), { recursive: true, force: true });
          return json(res, 200, { ok: true });
        });
      } finally {
        deletingTransfers.delete(id);
      }
    }

    const transferCompleteMatch = /^\/api\/transfers\/([0-9a-f-]+)\/complete$/i.exec(pathname);
    if (transferCompleteMatch && req.method === 'POST') {
      const id = transferCompleteMatch[1];
      // Completion is idempotent. A client may retry after the server saved
      // the file but the response was lost; serialize those requests and
      // return the already-created library entry instead of duplicating it.
      return withChunkWriteLock(`complete:${id}`, async () => {
        if (deletingTransfers.has(id)) return json(res, 404, { error: 'Transfer session is being cancelled.' });
        const completedFile = (await getAllFilesFrom(metaDir)).find((item) => item.transferId === id);
        if (completedFile) {
          await fsp.rm(path.join(transfersDir, id), { recursive: true, force: true }).catch(() => {});
          return json(res, 200, { file: completedFile, alreadyCompleted: true });
        }

        const transfer = await getTransfer(id);
        if (!transfer) return json(res, 404, { error: 'Transfer session not found or expired.' });
        const uploaded = new Set(transfer.uploadedChunks);
        const missingChunks = Array.from({ length: transfer.totalChunks }, (_, index) => index).filter((index) => !uploaded.has(index));
        if (missingChunks.length) return json(res, 409, { error: 'Some chunks are missing. Resume the transfer and try again.', missingChunks });

        const assembly = transfer.assembly && typeof transfer.assembly === 'object' ? transfer.assembly : {};
        const committedChunks = Number.isSafeInteger(assembly.completedChunks) ? assembly.completedChunks : 0;
        const fileId = safeId(assembly.fileId) ? assembly.fileId : crypto.randomUUID();
        const filePath = path.join(filesDir, `${fileId}.bin`);
        const assembledPath = path.join(transfersDir, id, 'assembled.tmp');
        const chunksDir = path.join(transfersDir, id, 'chunks');
        const manifestPath = path.join(transfersDir, id, 'manifest.json');
        const manifestBase = { ...transfer };
        delete manifestBase.uploadedChunks;

        // Persist an assembly ID before doing disk work. If the process stops
        // after renaming the assembled file but before metadata is committed,
        // the next completion request can move that same file back and finish.
        // Refresh the expiry timestamp even when resuming an existing
        // checkpoint. A large assembly must not be expired while it is active.
        await writeJsonAtomic(manifestPath, {
          ...manifestBase,
          assembly: { completedChunks: committedChunks, fileId },
          updatedAt: new Date().toISOString(),
        });

        const committedBytes = Math.min(committedChunks * transfer.chunkSize, transfer.size);
        let assembledStat = await fsp.stat(assembledPath).catch(() => null);
        const finalStat = await fsp.stat(filePath).catch(() => null);
        if ((!assembledStat || assembledStat.size < committedBytes) && finalStat?.isFile() && finalStat.size >= committedBytes) {
          await fsp.rm(assembledPath, { force: true });
          await fsp.rename(filePath, assembledPath);
          assembledStat = await fsp.stat(assembledPath);
        }
        if (assembledStat && assembledStat.size < committedBytes) {
          throw Object.assign(new Error('The saved assembly checkpoint is shorter than its recorded size.'), { statusCode: 500 });
        }
        if (committedChunks > 0 && !assembledStat) {
          throw Object.assign(new Error('The saved assembly checkpoint is missing its data file.'), { statusCode: 500 });
        }

        // Resume from the last durable 16-chunk checkpoint. Uncommitted source
        // chunks are kept; once a batch is synced and its checkpoint is saved,
        // only that batch's source chunks are reclaimed. Peak assembly overhead
        // therefore stays bounded to one batch rather than another full copy.
        const handle = await fsp.open(assembledPath, assembledStat ? 'r+' : 'w+', 0o600);
        const hash = crypto.createHash('sha256');
        try {
          await handle.truncate(committedBytes);
          if (committedBytes > 0) {
            const prefix = fs.createReadStream(assembledPath, { start: 0, end: committedBytes - 1 });
            for await (const bytes of prefix) hash.update(bytes);
          }

          let batchStart = committedChunks;
          for (let index = committedChunks; index < transfer.totalChunks; index += 1) {
            const chunkPath = path.join(chunksDir, `${index}.part`);
            const chunk = await fsp.readFile(chunkPath);
            const expected = Math.min(transfer.chunkSize, transfer.size - index * transfer.chunkSize);
            if (chunk.length !== expected) throw new Error(`Chunk ${index} failed integrity checks.`);
            hash.update(chunk);
            let written = 0;
            while (written < chunk.length) {
              const result = await handle.write(chunk, written, chunk.length - written, index * transfer.chunkSize + written);
              if (result.bytesWritten <= 0) throw new Error(`Could not write chunk ${index} to storage.`);
              written += result.bytesWritten;
            }

            const nextCompletedChunks = index + 1;
            if (nextCompletedChunks % 16 === 0 || nextCompletedChunks === transfer.totalChunks) {
              await handle.sync();
              await writeJsonAtomic(manifestPath, {
                ...manifestBase,
                assembly: { completedChunks: nextCompletedChunks, fileId },
                updatedAt: new Date().toISOString(),
              });
              if (nextCompletedChunks < transfer.totalChunks) {
                const cleanup = await Promise.allSettled(Array.from(
                  { length: nextCompletedChunks - batchStart },
                  (_, offset) => fsp.rm(path.join(chunksDir, `${batchStart + offset}.part`), { force: true }),
                ));
                for (const result of cleanup) {
                  if (result.status === 'rejected') console.warn(`[PocketBeam] Could not reclaim an assembled chunk: ${result.reason?.message || result.reason}`);
                }
              }
              batchStart = nextCompletedChunks;
            }
          }
          await handle.sync();
        } catch (error) {
          await handle.close().catch(() => {});
          // Keep the partial assembled file and every source chunk from the
          // active batch. The durable checkpoint lets a retry resume safely.
          throw error;
        }
        await handle.close();
        await fsp.rm(filePath, { force: true });
        await fsp.rename(assembledPath, filePath);
        const file = {
          id: fileId,
          transferId: id,
          originalName: transfer.originalName,
          relativePath: transfer.relativePath,
          mimeType: transfer.mimeType,
          size: transfer.size,
          sha256: hash.digest('hex'),
          createdAt: new Date().toISOString(),
        };
        try {
          await writeJsonAtomic(path.join(metaDir, `${fileId}.json`), file);
        } catch (error) {
          // Keep the completed assembly available for a metadata retry. If the
          // rename cannot be restored, getTransfer also checks the final path.
          await fsp.rename(filePath, assembledPath).catch((restoreError) => {
            console.error(`[PocketBeam] Could not restore completed assembly ${id}: ${restoreError.message}`);
          });
          throw error;
        }
        // The library entry is now durable. Cleanup failures must not make the
        // client think the transfer failed (which would invite a duplicate).
        await fsp.rm(path.join(transfersDir, id), { recursive: true, force: true }).catch((error) => {
          console.warn(`[PocketBeam] Could not remove completed transfer ${id}: ${error.message}`);
        });
        emit('file-added', { file });
        return json(res, 201, { file });
      });
    }

    if (pathname === '/api/presence' && req.method === 'POST') {
      const body = await readRequestJson(req, 4096);
      const deviceId = String(body.deviceId || '');
      if (!/^[A-Za-z0-9._:-]{1,80}$/.test(deviceId)) return json(res, 400, { error: 'Invalid device ID.' });
      const kind = ['mobile', 'tablet', 'desktop', 'other'].includes(body.kind) ? body.kind : 'other';

      // The owner is the browser opened on the same device as the localhost
      // server. LAN clients cannot claim this role; the first localhost
      // browser becomes the owner for this process/session lifetime.
      if (isLocalHostRequest(req) && (!ownerDeviceId || ownerDeviceId === deviceId)) {
        ownerDeviceId = deviceId;
        deviceNumbers.delete(deviceId);
      } else if (deviceId !== ownerDeviceId && !deviceNumbers.has(deviceId)) {
        deviceNumbers.set(deviceId, nextDeviceNumber++);
      }

      devices.set(deviceId, {
        deviceId,
        name: safeDeviceName(body.name),
        kind,
        lastSeen: Date.now(),
      });
      pruneDevices();
      const current = listDevices();
      emit('devices', { devices: current, ownerDeviceId, sessionId });
      return json(res, 200, { devices: current, ownerDeviceId, sessionId });
    }

    if (pathname === '/api/devices' && req.method === 'GET') {
      pruneDevices();
      return json(res, 200, { devices: listDevices() });
    }

    if (pathname === '/api/clipboard' && req.method === 'GET') {
      return json(res, 200, { clipboard });
    }

    if (pathname === '/api/clipboard' && req.method === 'POST') {
      const body = await readRequestJson(req, 28 * 1024);
      const text = String(body.text ?? '');
      if (!text.trim()) return json(res, 400, { error: 'Add some text before sharing.' });
      if (text.length > 12000) return json(res, 413, { error: 'Shared clipboard is limited to 12,000 characters.' });
      clipboard = {
        text,
        deviceId: String(body.deviceId || '').slice(0, 80),
        deviceName: safeDeviceName(body.deviceName),
        updatedAt: new Date().toISOString(),
      };
      emit('clipboard', { clipboard });
      return json(res, 201, { clipboard });
    }

    if (pathname === '/api/upload' && req.method === 'POST') {
      const originalName = safeFilename(url.searchParams.get('name'));
      const mimeType = safeMime(req.headers['content-type']);
      const declaredLength = Number(req.headers['content-length'] || 0);
      if (Number.isFinite(maxFileBytes) && declaredLength > maxFileBytes) {
        req.resume();
        return json(res, 413, { error: `File exceeds the ${formatBytes(maxFileBytes)} per-file limit.` });
      }
      if (!declaredLength && req.headers['content-length'] === '0') {
        return json(res, 400, { error: 'The selected file is empty.' });
      }
      const id = crypto.randomUUID();
      const filePath = path.join(filesDir, `${id}.bin`);
      const metaPath = path.join(metaDir, `${id}.json`);
      let size = 0;
      const hash = crypto.createHash('sha256');
      const limiter = new Transform({
        transform(chunk, encoding, callback) {
          size += chunk.length;
          if (Number.isFinite(maxFileBytes) && size > maxFileBytes) {
            const error = new Error('FILE_TOO_LARGE');
            error.code = 'FILE_TOO_LARGE';
            return callback(error);
          }
          hash.update(chunk);
          callback(null, chunk);
        },
      });
      try {
        await pipeline(req, limiter, fs.createWriteStream(filePath, { flags: 'wx', mode: 0o600 }));
        if (size === 0) {
          await fsp.rm(filePath, { force: true });
          return json(res, 400, { error: 'The selected file is empty.' });
        }
        const file = { id, originalName, relativePath: originalName, mimeType, size, sha256: hash.digest('hex'), createdAt: new Date().toISOString() };
        await writeJsonAtomic(metaPath, file);
        emit('file-added', { file });
        return json(res, 201, { file });
      } catch (error) {
        await fsp.rm(filePath, { force: true }).catch(() => {});
        if (error.code === 'FILE_TOO_LARGE') return json(res, 413, { error: `File exceeds the ${formatBytes(maxFileBytes)} per-file limit.` });
        if (error.code === 'ECONNRESET' || error.code === 'ERR_STREAM_PREMATURE_CLOSE') return;
        throw error;
      }
    }

    const contentMatch = /^\/api\/files\/([0-9a-f-]+)\/content$/i.exec(pathname);
    if (contentMatch && (req.method === 'GET' || req.method === 'HEAD')) {
      const id = contentMatch[1];
      if (!safeId(id)) return json(res, 400, { error: 'Invalid file ID.' });
      const item = await readJson(path.join(metaDir, `${id}.json`));
      if (!item) return json(res, 404, { error: 'File not found.' });
      return sendFileContent(req, res, path.join(filesDir, `${id}.bin`), item, url.searchParams.get('inline') === '1');
    }

    const deleteMatch = /^\/api\/files\/([0-9a-f-]+)$/i.exec(pathname);
    if (deleteMatch && req.method === 'DELETE') {
      const id = deleteMatch[1];
      if (!safeId(id)) return json(res, 400, { error: 'Invalid file ID.' });
      const item = await readJson(path.join(metaDir, `${id}.json`));
      if (!item) return json(res, 404, { error: 'File not found.' });
      await Promise.all([
        fsp.rm(path.join(filesDir, `${id}.bin`), { force: true }),
        fsp.rm(path.join(metaDir, `${id}.json`), { force: true }),
      ]);
      emit('file-deleted', { id });
      return json(res, 200, { ok: true });
    }

    if (pathname === '/api/notes' && req.method === 'GET') {
      return json(res, 200, { notes: await getAllNotesFrom(notesDir) });
    }

    if (pathname === '/api/notes' && req.method === 'POST') {
      const body = await readRequestJson(req, 24 * 1024);
      const text = String(body.text || '').trim();
      if (!text) return json(res, 400, { error: 'Write some text or paste a link first.' });
      if (text.length > 12000) return json(res, 413, { error: 'Notes are limited to 12,000 characters.' });
      const note = {
        id: crypto.randomUUID(),
        text,
        kind: /^https?:\/\//i.test(text) ? 'link' : 'text',
        createdAt: new Date().toISOString(),
      };
      await writeJsonAtomic(path.join(notesDir, `${note.id}.json`), note);
      emit('note-added', { note });
      return json(res, 201, { note });
    }

    const noteDeleteMatch = /^\/api\/notes\/([0-9a-f-]+)$/i.exec(pathname);
    if (noteDeleteMatch && req.method === 'DELETE') {
      const id = noteDeleteMatch[1];
      if (!safeId(id)) return json(res, 400, { error: 'Invalid note ID.' });
      const notePath = path.join(notesDir, `${id}.json`);
      const note = await readJson(notePath);
      if (!note) return json(res, 404, { error: 'Note not found.' });
      await fsp.rm(notePath, { force: true });
      emit('note-deleted', { id });
      return json(res, 200, { ok: true });
    }

    return json(res, 404, { error: 'API route not found.' });
  }

  async function readRequestJson(req, limit) {
    const chunks = [];
    let total = 0;
    for await (const chunk of req) {
      total += chunk.length;
      if (total > limit) {
        const error = new Error('Request body is too large.');
        error.statusCode = 413;
        throw error;
      }
      chunks.push(chunk);
    }
    try {
      return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    } catch {
      const error = new Error('Invalid JSON body.');
      error.statusCode = 400;
      throw error;
    }
  }

  function serveStatic(req, res, requestPath) {
    let decoded;
    try { decoded = decodeURIComponent(requestPath); } catch { return json(res, 400, { error: 'Invalid path.' }); }
    const clean = decoded === '/' ? '/index.html' : decoded;
    const filePath = path.resolve(PUBLIC_DIR, `.${clean}`);
    if (!filePath.startsWith(`${PUBLIC_DIR}${path.sep}`) && filePath !== PUBLIC_DIR) return json(res, 403, { error: 'Forbidden.' });
    fs.stat(filePath, (error, stat) => {
      if (error || !stat.isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        return res.end('Not found');
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Content-Length': stat.size,
        'Cache-Control': ext === '.html' || ext === '.js' || ext === '.css' || ext === '.webmanifest' ? 'no-cache' : 'public, max-age=3600',
      });
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(filePath).pipe(res);
    });
  }

  async function handleRequest(req, res) {
    setSecurityHeaders(res);
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    try {
      if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
      if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: 'Method not allowed.' });
      return serveStatic(req, res, url.pathname);
    } catch (error) {
      if (res.headersSent || res.destroyed) return;
      const status = error.statusCode || 500;
      if (status >= 500) console.error(`[PocketBeam] ${error.stack || error.message || error}`);
      return json(res, status, { error: status >= 500 ? 'PocketBeam hit an internal error. Check the PocketBeam launcher window or terminal.' : error.message });
    }
  }

  server = http.createServer((req, res) => { handleRequest(req, res); });
  server.headersTimeout = 60000;
  server.requestTimeout = 0;
  server.keepAliveTimeout = 5000;

  return {
    server,
    token,
    sessionId,
    port,
    host,
    dataDir,
    maxFileBytes,
    chunkSize,
    async listen() {
      await ensureDirectories();
      presenceSweep = setInterval(pruneDevices, 15000);
      presenceSweep.unref?.();
      await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, host, () => { server.off('error', reject); resolve(); });
      });
      return server.address();
    },
    close() {
      if (presenceSweep) clearInterval(presenceSweep);
      for (const client of sseClients) client.end();
      sseClients.clear();
      return new Promise((resolve, reject) => {
        if (!server.listening) return resolve();
        server.close((error) => error ? reject(error) : resolve());
      });
    },
  };
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const amount = bytes / (1024 ** index);
  return `${amount.toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

async function main() {
  const instance = createPocketBeamServer();
  try {
    const address = await instance.listen();
    const lan = getLanAddresses();
    const primaryIp = lan[0]?.address;
    const localUrl = `http://127.0.0.1:${address.port}/#${instance.token}`;
    const shareUrl = primaryIp ? `http://${primaryIp}:${address.port}/#${instance.token}` : `http://YOUR-DEVICE-IP:${address.port}/#${instance.token}`;

    console.log('\n┌────────────────────────────────────────────────────┐');
    console.log(`│  POCKETBEAM  •  PRIVATE LOCAL FILE BRIDGE  v${VERSION}  │`);
    console.log('└────────────────────────────────────────────────────┘');
    console.log(`\n  This device   : ${localUrl}`);
    console.log(`  Pairing link  : ${shareUrl}`);
    if (lan.length > 1) {
      console.log('  Other network adapters:');
      for (const adapter of lan) console.log(`    ${adapter.name}: http://${adapter.address}:${address.port}/#${instance.token}`);
    }
    console.log(`  Session key   : ${instance.token}`);
    console.log(`  File limit    : ${Number.isFinite(instance.maxFileBytes) ? `${formatBytes(instance.maxFileBytes)} per file` : 'No app cap (available storage / filesystem bound)'}`);
    console.log(`  Chunk size    : ${formatBytes(instance.chunkSize)}`);
    console.log(`  Data folder   : ${instance.dataDir}`);
    console.log('\n  QR code       : Open the PocketBeam page; its private QR appears automatically.');
    console.log('  Scan it from another device on the same Wi-Fi or hotspot.');
    if (!primaryIp) console.log('  No LAN IP detected yet. Connect to Wi-Fi or a hotspot and refresh the page.');
    if (process.platform === 'win32') {
      console.log('  Windows tip  : Allow Node.js through Windows Defender Firewall on Private networks.');
      console.log('                 If you dismissed the prompt, run scripts/allow-windows-firewall.ps1 as Administrator.');
    }
    console.log('\n  Keep this PocketBeam window or terminal open while transferring.');
    console.log('  Press Ctrl+C to stop. Existing files remain in the data folder.\n');
    if (process.env.TERMUX_VERSION && process.env.POCKETBEAM_NO_OPEN !== '1') {
      spawnSync('termux-open-url', [localUrl], { stdio: 'ignore' });
    } else if (process.env.POCKETBEAM_AUTO_OPEN === '1' && process.env.POCKETBEAM_NO_OPEN !== '1') {
      openBrowser(localUrl);
    }
  } catch (error) {
    console.error(`[PocketBeam] Failed to start: ${error.message}`);
    if (error.code === 'EADDRINUSE') console.error(`Port ${instance.port} is already in use. Try: PORT=8788 node server.js`);
    process.exitCode = 1;
  }
}

module.exports = { createPocketBeamServer, getLanAddresses, safeFilename, safeRelativePath, safeMime, parseByteRange, formatBytes, writeJsonAtomic };

if (require.main === module) main();
