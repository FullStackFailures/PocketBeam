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
  assert.match(html, /class="sidebar-nav"/);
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

test('appearance defaults to the operating system and supports persistent light, dark and system modes', async () => {
  const html = await read('public/index.html');
  const app = await read('public/app.js');
  const boot = await read('public/theme-init.js');
  const css = await read('public/styles.css');
  const worker = await read('public/sw.js');

  assert.match(html, /<script src="\\/theme-init\\.js"><\\/script>/);
  assert.match(html, /id="themeToggleButton"/);
  assert.match(html, /id="themeMenu"/);
  assert.match(html, /data-theme-mode="system"/);
  assert.match(html, /data-theme-mode="light"/);
  assert.match(html, /data-theme-mode="dark"/);
  assert.match(boot, /prefers-color-scheme: dark/);
  assert.match(boot, /localStorage\\.getItem/);
  assert.match(app, /function initThemeController\\(/);
  assert.match(app, /themeStorageKey/);
  assert.match(app, /toggle\\?\\.addEventListener\\('click'/);
  assert.match(app, /applyMode\\('system'\\)/);
  assert.match(css, /:root\\[data-theme="dark"\\]/);
  assert.match(css, /:root\\[data-theme="light"\\]/);
  assert.match(worker, /\\/theme-init\\.js/);
});

test('appearance defaults to the operating system and supports persistent light, dark and system modes', async () => {
  const html = await read('public/index.html');
  const app = await read('public/app.js');
  const boot = await read('public/theme-init.js');
  const css = await read('public/styles.css');
  const worker = await read('public/sw.js');

  assert.match(html, /<script src="\\/theme-init\\.js"><\\/script>/);
  assert.match(html, /id="themeToggleButton"/);
  assert.match(html, /id="themeMenu"/);
  assert.match(html, /data-theme-mode="system"/);
  assert.match(html, /data-theme-mode="light"/);
  assert.match(html, /data-theme-mode="dark"/);
  assert.match(boot, /prefers-color-scheme: dark/);
  assert.match(boot, /localStorage\\.getItem/);
  assert.match(app, /function initThemeController\\(/);
  assert.match(app, /themeStorageKey/);
  assert.match(app, /toggle\\?\\.addEventListener\\('click'/);
  assert.match(app, /applyMode\\('system'\\)/);
  assert.match(css, /:root\\[data-theme="dark"\\]/);
  assert.match(css, /:root\\[data-theme="light"\\]/);
  assert.match(worker, /\\/theme-init\\.js/);
});

test('workspace styling includes mobile navigation, keyboard focus and reduced motion', async () => {
  const css = await read('public/styles.css');
  assert.match(css, /\.mobile-nav\s*\{/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /@media \(max-width: 860px\)/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /min-height:\s*42px/);
});
