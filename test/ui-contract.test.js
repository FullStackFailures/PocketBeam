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
