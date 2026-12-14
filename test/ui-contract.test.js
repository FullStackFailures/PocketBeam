'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (relative) => fs.readFile(path.join(root, relative), 'utf8');

test('workspace navigation points to the four real product sections', async () => {
  const html = await read('public/index.html');
  const links = [...html.matchAll(/data-section-link="([^"]+)"/g)].map((match) => match[1]);
  const unique = [...new Set(links)];
  assert.deepEqual(unique.sort(), ['clipboardSection', 'devicesSection', 'filesSection', 'transferSection'].sort());
  for (const id of unique) assert.equal((html.match(new RegExp('id="' + id + '"', 'g')) || []).length, 1, 'Section must exist once: ' + id);
  assert.match(html, /class="mobile-nav"/);
  assert.match(html, /class="section-nav"/);
});

test('all browser script element bindings exist in the redesigned workspace', async () => {
  const html = await read('public/index.html');
  const app = await read('public/app.js');
  const htmlIds = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]));
  const selectors = [...new Set([...app.matchAll(/\$\(['"]#([^'"]+)['"]\)/g)].map((match) => match[1]))];
  const missing = selectors.filter((id) => !htmlIds.has(id));
  assert.deepEqual(missing, [], 'Missing HTML IDs: ' + missing.join(', '));
});

test('pairing QR stays in the page and upload has a keyboard path', async () => {
  const html = await read('public/index.html');
  const app = await read('public/app.js');
  assert.match(html, /id="pairQrPanel"(?![^>]*\shidden)/);
  assert.match(html, /id="pairQr"/);
  assert.match(app, /dropzone\.addEventListener\('keydown'/);
  assert.match(app, /fileInput\.click\(\)/);
});

test('pairing UI exposes alternate adapters and refreshes both the link and QR', async () => {
  const html = await read('public/index.html');
  const app = await read('public/app.js');
  assert.match(html, /id="networkAddressPicker"/);
  assert.match(html, /id="networkAddressSelect"/);
  assert.match(app, /selectedLanAddress/);
  assert.match(app, /networkAddressSelect.*addEventListener\('change'/s);
  assert.match(app, /qr\.addData\(pairedUrl\(\)\)/);
});

test('the pairing gate offers QR scanning and a camera-image fallback', async () => {
  const html = await read('public/index.html');
  const app = await read('public/app.js');
  const server = await read('server.js');
  for (const id of ['pairQrScanButton', 'pairQrPhotoButton', 'pairQrScannerPanel', 'pairQrVideo', 'pairQrStopButton', 'pairQrImageInput']) {
    assert.match(html, new RegExp(`id="${id}"`));
  }
  assert.match(html, /Or paste the session key/);
  assert.match(app, /new window\.BarcodeDetector\(\{ formats: \['qr_code'\] \}\)/);
  assert.match(app, /getUserMedia/);
  assert.match(app, /scanPairQrImage/);
  assert.match(app, /window\.location\.assign\(hostUrl\.href\)/);
  assert.match(app, /function invalidateSession\(\)/);
  assert.match(app, /response\.status === 401 && sessionToken/);
  assert.match(server, /camera=\(self\)/);
});

test('device UI distinguishes the localhost owner from numbered LAN peers', async () => {
  const app = await read('public/app.js');
  const server = await read('server.js');
  assert.match(server, /Owner of this session/);
  assert.match(server, /Connected device \$\{deviceNumber/);
  assert.match(server, /req\.socket\?\.remoteAddress/);
  assert.match(app, /device\.roleLabel/);
  assert.match(app, /device\.role === 'owner'/);
});

test('pause drains only active chunks and retry recovery does not spend retry budget', async () => {
  const app = await read('public/app.js');
  const server = await read('server.js');
  const pause = app.slice(app.indexOf('function pauseTask(task) {'), app.indexOf('function resumeTask(task) {'));
  const progress = app.slice(app.indexOf("xhr.upload.addEventListener('progress'"), app.indexOf("xhr.addEventListener('load'"));
  assert.match(pause, /xhr\.__pocketbeamPauseAbort = true/);
  assert.match(pause, /xhr\.abort\(\)/);
  assert.match(pause, /task\.activeXhrs\.size \? 'pausing' : 'paused'/);
  assert.match(app, /function settlePauseWhenDrained\(task\)/);
  assert.match(app, /if \(task\.paused \|\| error\.code === 'UPLOAD_PAUSED'\) \{/);
  assert.match(progress, /updateTransferProgress\(task\)/);
  assert.doesNotMatch(progress, /renderTransferQueue\(\)/);
  assert.match(app, /await waitIfPaused\(task\);\s+if \(task\.cancelled\) throw new Error\('Transfer cancelled.'\);\s+task\.state = 'finalizing'/);
  assert.match(app, /await task\.runPromise\.catch/);
  assert.match(app, /let failures = 0/);
  assert.match(app, /completeTransferWithRecovery/);
  assert.match(app, /task\.state = 'finalizing'/);
  assert.match(app, /\['completed', 'cancelled', 'cancelling', 'finalizing'\]\.includes\(task\.state\)/);
  assert.match(app, /const latest = await api\('\/api\/transfers'\)/);
  assert.match(app, /const recoverable = allTransfers/);
  assert.doesNotMatch(app, /transfer\.totalChunks > \(transfer\.uploadedChunks \|\| \[\]\)\.length/);
  assert.match(server, /\.uploading/);
  assert.match(server, /await fsp\.rename\(tempPath, chunkPath\)/);
});

test('transfer progress updates existing rows and the queue cannot overflow its column', async () => {
  const app = await read('public/app.js');
  const css = await read('public/styles.css');
  assert.match(app, /row\.dataset\.taskId = task\.id/);
  assert.match(app, /function updateTransferProgress\(task\)/);
  assert.match(css, /\.transfer-queue-wrap, \.transfer-queue, \.transfer-row \{ width: 100%; max-width: 100%; min-width: 0; \}/);
  assert.match(css, /\.transfer-row-top \{[^}]*min-width: 0/);
  assert.match(css, /\.transfer-main \{ min-width: 0; flex: 1 1 auto; overflow: hidden; \}/);
});

test('the service worker cache is versioned for the current app release', async () => {
  const html = await read('public/index.html');
  const worker = await read('public/sw.js');
  const pkg = JSON.parse(await read('package.json'));
  assert.equal(pkg.version, '3.2.2');
  assert.ok(html.includes('PocketBeam <b>3.2.2</b>'));
  assert.match(worker, /pocketbeam-static-v3-2-2/);
});

test('appearance follows the operating system by default and supports saved theme choices', async () => {
  const html = await read('public/index.html');
  const app = await read('public/app.js');
  const boot = await read('public/theme-init.js');
  const css = await read('public/styles.css');
  const worker = await read('public/sw.js');

  assert.ok(html.includes('<script src="/theme-init.js"></script>'));
  assert.ok(html.includes('id="themeToggleButton"'));
  assert.ok(html.includes('id="themeMenu"'));
  assert.ok(html.includes('data-theme-mode="system"'));
  assert.ok(html.includes('data-theme-mode="light"'));
  assert.ok(html.includes('data-theme-mode="dark"'));
  assert.ok(html.includes('<h1 id="pageTitle">Your devices, in sync.</h1>'));

  assert.ok(boot.includes("prefers-color-scheme: dark"));
  assert.ok(boot.includes("localStorage.getItem"));
  assert.ok(boot.includes("root.dataset.themeMode = mode"));
  assert.ok(app.includes("function initThemeController()"));
  assert.ok(app.includes("toggle?.addEventListener('click'"));
  assert.ok(app.includes("applyMode('system')"));
  assert.ok(app.includes("localStorage.removeItem(themeStorageKey)"));

  assert.ok(css.includes(':root[data-theme="light"]'));
  assert.ok(css.includes(':root[data-theme="dark"]'));
  assert.ok(worker.includes("'/theme-init.js'"));
});

test('fonts are bundled locally so the interface never calls out to the internet', async () => {
  const html = await read('public/index.html');
  const css = await read('public/styles.css');
  const worker = await read('public/sw.js');
  assert.doesNotMatch(html + css, /fonts\.googleapis|fonts\.gstatic|https?:\/\/(?!www\.w3\.org)/);
  for (const file of ['geist-latin-wght-normal.woff2', 'bricolage-grotesque-latin-wght-normal.woff2', 'geist-mono-latin-400-normal.woff2']) {
    assert.ok(css.includes('/fonts/' + file), 'CSS must load ' + file);
    assert.ok(worker.includes('/fonts/' + file), 'Service worker must cache ' + file);
    await fs.access(path.join(root, 'public', 'fonts', file));
  }
});

test('workspace styling includes mobile navigation, keyboard focus and reduced motion', async () => {
  const css = await read('public/styles.css');
  assert.match(css, /\.mobile-nav\s*\{/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /@media \(max-width: 860px\)/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /min-height:\s*42px/);
});

test('the unreliable folder picker is removed while multi-file selection remains', async () => {
  const html = await read('public/index.html');
  const app = await read('public/app.js');
  assert.doesNotMatch(html, /folderInput|browseFolderButton|Choose folder|folderPickerNote/);
  assert.doesNotMatch(app, /folderInput|browseFolderButton|chooseFolder|handleFolderSelection|showDirectoryPicker/);
  assert.match(html, /id="browseFilesButton"/);
});

test('default data follows the launch working directory and preserves legacy libraries', async () => {
  const server = await read('server.js');
  const windows = await read('scripts/start-windows.ps1');
  const linux = await read('start-pocketbeam.sh');
  assert.match(server, /path\.resolve\(process\.cwd\(\), 'data'\)/);
  assert.match(server, /hasLegacyUserDataAt/);
  assert.match(server, /fs\.cpSync\(source, path\.join\(preferred, name\)/);
  assert.match(windows, /Set-Location \$ProjectRoot/);
  assert.match(linux, /cd "\$PROJECT_ROOT"/);
});

test('header, favicon, PWA icon and README all use the canonical PocketBeam logo', async () => {
  const html = await read('public/index.html');
  const manifest = JSON.parse(await read('public/manifest.webmanifest'));
  const readme = await read('README.md');
  const svg = await read('public/icon.svg');
  const css = await read('public/styles.css');
  const worker = await read('public/sw.js');

  assert.match(html, /<img class="brand-mark" src="\/icon\.svg" alt="" aria-hidden="true">/);
  assert.match(html, /rel="icon" href="\/icon\.svg"/);
  assert.equal(manifest.icons[0].src, '/icon.svg');
  assert.match(readme, /src="public\/icon\.svg"/);
  assert.match(svg, /fill="#f3f0e8"/);
  assert.match(svg, /fill="#ff7a3d"/);
  assert.match(svg, /stroke="#17150f"/);
  assert.match(css, /\.brand-mark \{ display: block; width: 30px; height: 30px; flex: 0 0 30px;/);
  assert.match(worker, /pocketbeam-static-v3-2-2-brand1/);
});
