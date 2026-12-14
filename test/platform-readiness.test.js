'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');

const root = path.join(__dirname, '..');

test('cross-platform host launchers and Android setup are included', async () => {
  const requiredFiles = [
    'Start-PocketBeam.bat',
    'scripts/start-windows.ps1',
    'scripts/allow-windows-firewall.ps1',
    'start-pocketbeam.sh',
    'scripts/install-android.sh',
    'scripts/start-android.sh',
    'scripts/update-android.sh',
  ];

  for (const file of requiredFiles) {
    await assert.doesNotReject(fs.access(path.join(root, file)), `Missing platform entry point: ${file}`);
  }
});

test('Windows firewall recovery allows LAN peers on any network profile without opening all remote addresses', async () => {
  const script = await fs.readFile(path.join(root, 'scripts', 'allow-windows-firewall.ps1'), 'utf8');
  assert.match(script, /-Profile Any/);
  assert.match(script, /-RemoteAddress LocalSubnet/);
  assert.match(script, /PocketBeam TCP .*Local subnet/);
  assert.match(script, /Private LAN/);
});

test('consumer documentation defines iOS as a connected browser, not a host', async () => {
  const readme = await fs.readFile(path.join(root, 'README.md'), 'utf8');
  assert.match(readme, /Windows 10\/11/);
  assert.match(readme, /Linux/);
  assert.match(readme, /Android/);
  assert.match(readme, /iPhone \/ iPad/);
  assert.match(readme, /iOS does not provide a supported way for this Node\.js service to run as a persistent local-network host/i);
  assert.match(readme, /Start the host on Windows, Linux\/macOS, or Android/i);
});

test('pairing UI includes a local QR code and does not depend on a remote QR service', async () => {
  const html = await fs.readFile(path.join(root, 'public', 'index.html'), 'utf8');
  const client = await fs.readFile(path.join(root, 'public', 'app.js'), 'utf8');
  const worker = await fs.readFile(path.join(root, 'public', 'sw.js'), 'utf8');
  const vendor = await fs.readFile(path.join(root, 'public', 'vendor', 'qrcode-generator.js'), 'utf8');
  const server = await fs.readFile(path.join(root, 'server.js'), 'utf8');

  assert.match(html, /id="pairQrPanel"(?![^>]*\shidden)/);
  assert.match(html, /generated locally for the current session/i);
  assert.doesNotMatch(html, /id="showQrButton"/);
  assert.match(html, /vendor\/qrcode-generator\.js/);
  assert.match(client, /function renderPairQr\(/);
  assert.match(client, /qr\.createSvgTag/);
  assert.match(client, /function updateConnectionUI\(\)[\s\S]*?renderPairQr\(\)/);
  assert.doesNotMatch(client, /showQrButton/);
  assert.match(worker, /\/vendor\/qrcode-generator\.js/);
  assert.match(vendor, /Copyright \(c\) 2009 Kazuhiko Arase/);
  assert.doesNotMatch(html, /https?:\/\/[^"' ]*(?:qrserver|chart\.api|quickchart)/i);
  assert.match(server, /QR code\s+: Open the PocketBeam page; its private QR appears automatically/);
  assert.doesNotMatch(server, /qrencode/);
});

test('the product keeps multi-file selection available and does not expose the unreliable folder picker', async () => {
  const html = await fs.readFile(path.join(root, 'public', 'index.html'), 'utf8');
  const client = await fs.readFile(path.join(root, 'public', 'app.js'), 'utf8');
  assert.match(html, /id="fileInput" type="file" multiple/);
  assert.match(html, /id="browseFilesButton"/);
  assert.doesNotMatch(html, /folderInput|browseFolderButton|Choose folder/);
  assert.doesNotMatch(client, /folderInput|browseFolderButton|showDirectoryPicker|webkitdirectory/);
});
