'use strict';

const $ = (selector) => document.querySelector(selector);
const themeStorageKey = 'pocketbeam.theme-mode.v1';

function initThemeController() {
  const root = document.documentElement;
  const toggle = $('#themeToggleButton');
  const menu = $('#themeMenu');
  const modeButtons = [...document.querySelectorAll('[data-theme-mode]')];
  const media = typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null;
  let mode = ['system', 'light', 'dark'].includes(root.dataset.themeMode)
    ? root.dataset.themeMode
    : 'system';

  function applyMode(nextMode, persist = false) {
    if (!['system', 'light', 'dark'].includes(nextMode)) return;
    mode = nextMode;
    const theme = mode === 'system' ? (media?.matches ? 'dark' : 'light') : mode;
    root.dataset.theme = theme;
    root.dataset.themeMode = mode;
    root.style.colorScheme = theme;

    const themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) themeColor.content = theme === 'dark' ? '#11100e' : '#f3f0e8';

    if (toggle) {
      toggle.setAttribute('aria-pressed', String(theme === 'dark'));
      toggle.setAttribute('aria-label', theme === 'dark' ? 'Dark theme enabled. Switch to light theme' : 'Light theme enabled. Switch to dark theme');
      toggle.title = theme === 'dark' ? 'Dark theme · switch to light' : 'Light theme · switch to dark';
      toggle.innerHTML = theme === 'dark'
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'
        : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 15.2A8.7 8.7 0 0 1 8.8 3.5 8.8 8.8 0 1 0 20.5 15.2Z"/></svg>';
    }

    for (const button of modeButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.themeMode === mode));
    }

    if (persist) {
      try {
        if (mode === 'system') localStorage.removeItem(themeStorageKey);
        else localStorage.setItem(themeStorageKey, mode);
      } catch {
        // The current tab still changes theme when persistence is unavailable.
      }
    }
  }

  toggle?.addEventListener('click', () => {
    const currentTheme = root.dataset.theme === 'dark' ? 'dark' : 'light';
    applyMode(currentTheme === 'dark' ? 'light' : 'dark', true);
  });

  for (const button of modeButtons) {
    button.addEventListener('click', () => {
      applyMode(button.dataset.themeMode, true);
      if (menu) menu.open = false;
    });
  }

  if (media?.addEventListener) {
    media.addEventListener('change', () => {
      if (mode === 'system') applyMode('system');
    });
  } else if (media?.addListener) {
    media.addListener(() => {
      if (mode === 'system') applyMode('system');
    });
  }

  applyMode(mode);
}

initThemeController();

const tokenStorageKey = 'pocketbeam.session.v2';
const deviceIdStorageKey = 'pocketbeam.device-id.v2';
const deviceNameStorageKey = 'pocketbeam.device-name.v2';
const routeToken = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : '';
let sessionToken = routeToken || localStorage.getItem(tokenStorageKey) || '';
if (routeToken) {
  localStorage.setItem(tokenStorageKey, routeToken);
  history.replaceState(null, '', window.location.pathname + window.location.search);
}

const createId = () => {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return [...bytes].map((value) => value.toString(16).padStart(2, '0')).join('');
};
const deviceId = localStorage.getItem(deviceIdStorageKey) || createId();
localStorage.setItem(deviceIdStorageKey, deviceId);

let deviceName = localStorage.getItem(deviceNameStorageKey) || detectDeviceName();
let allFiles = [];
let allNotes = [];
let allTransfers = [];
let connectedDevices = [];
let sharedClipboard = null;
let sessionInfo = null;
let selectedLanAddress = '';
let eventSource = null;
let toastTimer;
let queueRunning = false;
let heartbeatTimer = null;
let currentPreviewUrl = null;
const transferTasks = [];
const claimedTransferIds = new Set();

const fileInput = $('#fileInput');
const folderInput = $('#folderInput');
const dropzone = $('#dropzone');

function detectDeviceName() {
  const ua = navigator.userAgent || '';
  const isIPad = /iPad/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  if (isIPad || /Tablet/i.test(ua)) return 'iPad';
  if (/Android/i.test(ua)) return 'Android device';
  if (/iPhone|iPod/i.test(ua)) return 'iPhone';
  if (/Windows/i.test(ua)) return 'Windows PC';
  if (/Macintosh|Mac OS/i.test(ua)) return 'Mac';
  if (/Linux/i.test(ua)) return 'Linux device';
  return 'My device';
}

function svgIcon(name) {
  const paths = {
    file: '<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.5"/><path d="m21 15-5-5L5 20"/>',
    video: '<rect x="3" y="5" width="13" height="14" rx="2"/><path d="m16 10 5-3v10l-5-3z"/>',
    audio: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    archive: '<path d="M4 7h16v14H4zM3 3h18v4H3z"/><path d="M10 11h4M10 15h4"/>',
    document: '<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5M9 13h7M9 17h7"/>',
    download: '<path d="M12 3v12m-5-5 5 5 5-5"/><path d="M4 17v3h16v-3"/>',
    eye: '<path d="M2.5 12s3.2-6 9.5-6 9.5 6 9.5 6-3.2 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.5"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 14h10l1-14M9 7V4h6v3"/>',
    pause: '<path d="M8 5h3v14H8zM15 5h3v14h-3z"/>',
    play: '<path d="m8 5 11 7-11 7z"/>',
    refresh: '<path d="M20 7v5h-5M4 17v-5h5M5.8 9a7 7 0 0 1 11.7-2L20 12M4 12l2.4 4.9a7 7 0 0 0 11.8-1.7"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/>',
    desktop: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
    tablet: '<rect x="5" y="2.5" width="14" height="19" rx="2"/><path d="M11 18.5h2"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    folder: '<path d="M3 6a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  };
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${paths[name] || paths.file}</svg>`;
}

function showToast(message) {
  const toast = $('#toast');
  toast.textContent = String(message || 'Done');
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 3100);
}

function formatBytes(bytes) {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const index = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1);
  return `${(value / (1024 ** index)).toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '—';
  if (seconds < 60) return `${Math.ceil(seconds)}s left`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${Math.ceil(seconds % 60)}s left`;
  return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m left`;
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Just now';
  return new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(date);
}

function pairedUrl() {
  const hostIp = selectedLanAddress || sessionInfo?.localAddresses?.[0]?.address;
  const port = window.location.port ? `:${window.location.port}` : '';
  const protocol = window.location.protocol;
  const host = hostIp || window.location.hostname;
  return `${protocol}//${host}${port}/#${sessionToken}`;
}

async function copyText(value) {
  const text = String(value ?? '');
  try {
    if (navigator.clipboard?.writeText && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
    } else {
      const temporary = document.createElement('textarea');
      temporary.value = text;
      temporary.setAttribute('readonly', '');
      temporary.style.position = 'fixed';
      temporary.style.opacity = '0';
      document.body.appendChild(temporary);
      temporary.select();
      const copied = document.execCommand('copy');
      temporary.remove();
      if (!copied) throw new Error('Clipboard permission is unavailable. Select and copy the text manually.');
    }
    showToast('Copied to clipboard');
  } catch (error) {
    showToast(error.message || 'Could not copy this text');
  }
}

function showPairGate() {
  $('#pairGate').hidden = false;
  $('#pairKeyInput').focus();
}

function invalidateSession() {
  sessionToken = '';
  localStorage.removeItem(tokenStorageKey);
  if (eventSource) eventSource.close();
  eventSource = null;
  if (heartbeatTimer) clearInterval(heartbeatTimer);
  heartbeatTimer = null;
  renderDevices([]);
  updateHostStatus('warning', 'Session changed · Pair again');
  showPairGate();
}

function extractPairingKey(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  try {
    const scannedUrl = new URL(raw);
    if (!['http:', 'https:'].includes(scannedUrl.protocol) || scannedUrl.username || scannedUrl.password) return '';
    let fragmentKey = '';
    try {
      fragmentKey = decodeURIComponent(scannedUrl.hash.replace(/^#/, ''));
    } catch {
      // A malformed percent escape in a pasted URL should not become a token.
      fragmentKey = '';
    }
    const key = fragmentKey || scannedUrl.searchParams.get('key') || '';
    if (!key) return '';
    if (scannedUrl.origin !== window.location.origin) {
      // A non-owner may still be on an old LAN adapter URL when the host
      // restarts or selects another adapter. Follow the host URL encoded in
      // its freshly generated QR rather than trying the new key on the old
      // origin. The path is pinned to `/` so a QR cannot send us to an
      // unrelated application route.
      const hostUrl = new URL('/', scannedUrl.origin);
      hostUrl.hash = key;
      showToast('Opening the PocketBeam host shown in this QR code…');
      window.location.assign(hostUrl.href);
      return '';
    }
    return key;
  } catch {
    return raw.replace(/^#/, '');
  }
}

function acceptPairingKey(value) {
  const key = extractPairingKey(value);
  if (key.length < 20) return showToast('That session key or pairing QR looks incomplete.');
  stopPairQrScanner();
  sessionToken = key;
  localStorage.setItem(tokenStorageKey, sessionToken);
  $('#pairGate').hidden = true;
  boot();
}

async function api(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (sessionToken) headers.set('Authorization', `Bearer ${sessionToken}`);
  if (options.body && !(options.body instanceof Blob) && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const response = await fetch(path, { ...options, headers, cache: 'no-store' });
  let payload = {};
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && sessionToken) invalidateSession();
    const error = new Error(payload.error || `Request failed (${response.status}).`);
    error.status = response.status;
    error.payload = payload;
    throw error;
  }
  return payload;
}

function renderPairQr() {
  const target = $('#pairQr');
  if (!target || !sessionToken) return;
  target.replaceChildren();
  if (typeof window.qrcode !== 'function') {
    target.textContent = 'QR generation is unavailable. Copy the pairing link instead.';
    return;
  }
  try {
    const qr = window.qrcode(0, 'M');
    qr.addData(pairedUrl());
    qr.make();
    target.innerHTML = qr.createSvgTag({
      cellSize: 5,
      margin: 4,
      alt: 'PocketBeam pairing link',
      title: 'Scan to connect to PocketBeam',
    });
  } catch {
    target.textContent = 'This pairing link is too long to create a QR code. Copy the link instead.';
  }
}


let pairQrStream = null;
let pairQrAnimationFrame = 0;
let pairQrDetector = null;

function stopPairQrScanner() {
  if (pairQrAnimationFrame) cancelAnimationFrame(pairQrAnimationFrame);
  pairQrAnimationFrame = 0;
  if (pairQrStream) {
    for (const track of pairQrStream.getTracks()) track.stop();
    pairQrStream = null;
  }
  const video = $('#pairQrVideo');
  if (video) {
    video.pause();
    video.srcObject = null;
  }
  const panel = $('#pairQrScannerPanel');
  if (panel) panel.hidden = true;
  const button = $('#pairQrScanButton');
  if (button) button.hidden = false;
}

async function handleScannedPairingValue(value) {
  const key = extractPairingKey(value);
  if (key.length < 20) return false;
  $('#pairKeyInput').value = key;
  acceptPairingKey(key);
  return true;
}

async function scanPairQrFrame() {
  const video = $('#pairQrVideo');
  if (!video || !pairQrDetector || !pairQrStream) return;
  try {
    if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      const results = await pairQrDetector.detect(video);
      if (results.length && await handleScannedPairingValue(results[0].rawValue)) return;
    }
  } catch {
    // A frame may not yet be decodable while the camera is starting.
  }
  if (pairQrStream) pairQrAnimationFrame = requestAnimationFrame(scanPairQrFrame);
}

async function startPairQrScanner() {
  if (typeof window.BarcodeDetector !== 'function') {
    showToast('QR scanning is not supported by this browser. Use the phone camera to open the pairing link, or paste the session key.');
    return;
  }
  try {
    pairQrDetector = new window.BarcodeDetector({ formats: ['qr_code'] });
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      showToast('Live camera access is blocked on this local HTTP page. Choose “Take photo of QR” to capture the host code.');
      $('#pairQrImageInput').click();
      return;
    }
    pairQrStream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' } },
    });
    const video = $('#pairQrVideo');
    video.srcObject = pairQrStream;
    $('#pairQrScannerPanel').hidden = false;
    $('#pairQrScanButton').hidden = true;
    await video.play();
    scanPairQrFrame();
  } catch (error) {
    stopPairQrScanner();
    showToast(error.name === 'NotAllowedError'
      ? 'Camera permission was denied. Paste the session key or use the phone camera app.'
      : `Could not start QR scanning: ${error.message || 'camera unavailable'}`);
  }
}

async function scanPairQrImage(file) {
  if (!file) return;
  if (typeof window.BarcodeDetector !== 'function' || typeof createImageBitmap !== 'function') {
    showToast('This browser cannot read QR images. Open the pairing link with the camera app or paste the session key.');
    return;
  }
  try {
    const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
    const bitmap = await createImageBitmap(file);
    try {
      const results = await detector.detect(bitmap);
      if (!results.length) return showToast('No PocketBeam QR code was found in that image.');
      await handleScannedPairingValue(results[0].rawValue);
    } finally {
      bitmap.close?.();
    }
  } catch (error) {
    showToast(`Could not read that QR image: ${error.message || 'unsupported image'}`);
  } finally {
    $('#pairQrImageInput').value = '';
  }
}

function updateConnectionUI() {
  const addresses = sessionInfo?.localAddresses || [];
  const selected = addresses.find((item) => item.address === selectedLanAddress) || addresses[0];
  selectedLanAddress = selected?.address || '';

  const picker = $('#networkAddressPicker');
  const select = $('#networkAddressSelect');
  if (picker && select) {
    select.replaceChildren();
    for (const item of addresses) {
      const option = document.createElement('option');
      option.value = item.address;
      option.textContent = `${item.name || 'Network adapter'} — ${item.address}`;
      select.append(option);
    }
    select.value = selectedLanAddress;
    picker.hidden = addresses.length < 2;
  }

  $('#connectUrl').textContent = pairedUrl();
  renderPairQr();
  $('#networkHint').textContent = selected
    ? `${selected.name || 'Network'} · ${selected.address}`
    : 'No Wi-Fi address detected';
  $('#fileLimit').textContent = Number.isFinite(sessionInfo?.maxFileBytes)
    ? `Up to ${formatBytes(sessionInfo.maxFileBytes)} / file`
    : Number.isFinite(sessionInfo?.availableStorageBytes)
      ? `No cap · ${formatBytes(sessionInfo.availableStorageBytes)} free`
      : 'No cap · storage-limited';
}

function createFileRow(file) {
  const row = document.createElement('article');
  row.className = 'file-row';
  const icon = document.createElement('span');
  icon.className = 'file-type-icon';
  const mime = String(file.mimeType || '');
  icon.innerHTML = svgIcon(mime.startsWith('image/') ? 'image' : mime.startsWith('video/') ? 'video' : mime.startsWith('audio/') ? 'audio' : mime.includes('zip') || mime.includes('compressed') ? 'archive' : 'document');
  const details = document.createElement('div');
  details.className = 'file-details';
  const title = document.createElement('div');
  title.className = 'file-title';
  title.textContent = file.originalName || 'Untitled file';
  const subtitle = document.createElement('div');
  subtitle.className = 'file-subtitle';
  subtitle.textContent = [file.relativePath && file.relativePath !== file.originalName ? file.relativePath : '', formatBytes(file.size), formatDate(file.createdAt)].filter(Boolean).join(' · ');
  details.append(title, subtitle);
  const actions = document.createElement('div');
  actions.className = 'file-actions';
  const previewable = mime.startsWith('image/') || mime.startsWith('video/') || mime.startsWith('audio/') || mime === 'application/pdf' || mime.startsWith('text/');
  if (previewable) {
    const preview = document.createElement('button');
    preview.type = 'button';
    preview.className = 'file-action';
    preview.setAttribute('aria-label', `Preview ${file.originalName}`);
    preview.title = 'Preview';
    preview.innerHTML = svgIcon('eye');
    preview.addEventListener('click', () => openPreview(file));
    actions.appendChild(preview);
  }
  const download = document.createElement('a');
  download.className = 'file-action';
  download.setAttribute('aria-label', `Download ${file.originalName}`);
  download.title = 'Download';
  download.href = `/api/files/${encodeURIComponent(file.id)}/content?key=${encodeURIComponent(sessionToken)}`;
  download.download = file.originalName;
  download.innerHTML = svgIcon('download');
  actions.appendChild(download);
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'file-action danger';
  remove.setAttribute('aria-label', `Delete ${file.originalName}`);
  remove.title = 'Delete';
  remove.innerHTML = svgIcon('trash');
  remove.addEventListener('click', () => deleteFile(file));
  actions.appendChild(remove);
  row.append(icon, details, actions);
  return row;
}

function renderFiles() {
  const list = $('#fileList');
  const query = $('#fileSearch').value.trim().toLowerCase();
  const filtered = allFiles.filter((file) => `${file.originalName} ${file.relativePath || ''}`.toLowerCase().includes(query));
  $('#fileCount').textContent = String(allFiles.length);
  $('#fileCountBubble').textContent = String(allFiles.length);
  list.replaceChildren();
  if (!filtered.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    const icon = document.createElement('span');
    icon.className = 'empty-icon';
    icon.innerHTML = svgIcon('folder');
    const title = document.createElement('strong');
    title.textContent = query ? 'No matching files' : 'No files yet';
    const hint = document.createElement('span');
    hint.textContent = query ? 'Try a different search term.' : 'Choose files above or connect another device to send something here.';
    empty.append(icon, title, hint);
    if (!query) {
      const choose = document.createElement('button');
      choose.type = 'button';
      choose.className = 'empty-action';
      choose.textContent = 'Choose files';
      choose.addEventListener('click', () => fileInput.click());
      empty.appendChild(choose);
    }
    list.appendChild(empty);
    return;
  }
  for (const file of filtered) list.appendChild(createFileRow(file));
}

function createNoteRow(note) {
  const row = document.createElement('article');
  row.className = 'note-row';
  const text = document.createElement('div');
  text.className = 'note-text';
  text.textContent = note.text;
  const foot = document.createElement('div');
  foot.className = 'note-row-foot';
  const date = document.createElement('span');
  date.className = 'note-date';
  date.textContent = formatDate(note.createdAt);
  const actions = document.createElement('div');
  actions.className = 'note-actions';
  const copy = document.createElement('button');
  copy.type = 'button';
  copy.textContent = 'Copy';
  copy.addEventListener('click', () => copyText(note.text));
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.textContent = 'Delete';
  remove.addEventListener('click', async () => {
    try { await api(`/api/notes/${encodeURIComponent(note.id)}`, { method: 'DELETE' }); await refreshData(); showToast('Saved note deleted'); }
    catch (error) { showToast(error.message); }
  });
  actions.append(copy, remove);
  foot.append(date, actions);
  row.append(text, foot);
  return row;
}

function renderNotes() {
  const list = $('#noteList');
  list.replaceChildren();
  $('#noteCount').textContent = String(allNotes.length);
  if (!allNotes.length) {
    const empty = document.createElement('div');
    empty.className = 'note-empty';
    empty.textContent = 'No saved notes.';
    list.appendChild(empty);
    return;
  }
  for (const note of allNotes.slice(0, 8)) list.appendChild(createNoteRow(note));
}

function renderClipboard() {
  const current = $('#clipboardCurrent');
  current.replaceChildren();
  if (!sharedClipboard?.text) {
    const empty = document.createElement('div');
    empty.className = 'clipboard-empty';
    empty.textContent = 'No text has been shared in this session.';
    current.appendChild(empty);
    return;
  }
  const card = document.createElement('div');
  card.className = 'clipboard-preview';
  const top = document.createElement('div');
  top.className = 'clipboard-preview-top';
  const source = document.createElement('span');
  source.textContent = `Shared by ${sharedClipboard.deviceName || 'A device'}`;
  const text = document.createElement('div');
  text.className = 'clipboard-preview-text';
  text.textContent = sharedClipboard.text;
  const foot = document.createElement('div');
  foot.className = 'clipboard-preview-foot';
  const when = document.createElement('small');
  when.textContent = formatDate(sharedClipboard.updatedAt);
  const buttons = document.createElement('div');
  buttons.className = 'note-actions';
  const copy = document.createElement('button');
  copy.type = 'button';
  copy.className = 'transfer-control';
  copy.innerHTML = `${svgIcon('copy')} Copy`;
  copy.addEventListener('click', () => copyText(sharedClipboard.text));
  const save = document.createElement('button');
  save.type = 'button';
  save.className = 'transfer-control';
  save.textContent = 'Save note';
  save.addEventListener('click', async () => {
    try {
      await api('/api/notes', { method: 'POST', body: JSON.stringify({ text: sharedClipboard.text }) });
      await refreshData();
      $('#notesDetails').open = true;
      showToast('Saved to notes');
    } catch (error) { showToast(error.message); }
  });
  buttons.append(copy, save);
  top.appendChild(source);
  foot.append(when, buttons);
  card.append(top, text, foot);
  current.appendChild(card);
}

function deviceIcon(kind) {
  return kind === 'mobile' ? 'phone' : kind === 'tablet' ? 'tablet' : 'desktop';
}

function renderDevices(devices = connectedDevices) {
  connectedDevices = Array.isArray(devices) ? devices : [];
  $('#deviceCount').textContent = String(connectedDevices.length);
  $('#deviceCountBadge').textContent = String(connectedDevices.length);
  const list = $('#deviceList');
  list.replaceChildren();
  if (!connectedDevices.length) {
    const empty = document.createElement('div');
    empty.className = 'device-empty';
    empty.textContent = 'Waiting for another device to connect.';
    list.appendChild(empty);
    return;
  }
  for (const device of connectedDevices) {
    const item = document.createElement('div');
    item.className = `device-item${device.role === 'owner' ? ' is-owner' : ''}`;
    const avatar = document.createElement('span');
    avatar.className = 'device-avatar';
    avatar.innerHTML = svgIcon(deviceIcon(device.kind));
    const copy = document.createElement('div');
    copy.className = 'device-copy';
    const name = document.createElement('strong');
    name.textContent = device.name || 'Device';
    const state = document.createElement('span');
    const thisBrowser = device.deviceId === deviceId ? ' · This browser' : '';
    state.textContent = `${device.roleLabel || (device.role === 'owner' ? 'Owner of this session' : `Connected device ${device.deviceNumber || '—'}`)}${thisBrowser}`;
    copy.append(name, state);
    item.append(avatar, copy);
    if (device.deviceId === deviceId) {
      const you = document.createElement('span');
      you.className = 'you-chip';
      you.textContent = 'YOU';
      item.appendChild(you);
    }
    list.appendChild(item);
  }
}

function renderRecoveries() {
  const panel = $('#recoveryPanel');
  // Every listed transfer is unfinished until its completion metadata is committed.
  // A crash may occur after all chunks arrive but before the final response.
  const recoverable = allTransfers;
  if (!recoverable.length) {
    panel.hidden = true;
    return;
  }
  panel.hidden = false;
  $('#recoveryText').textContent = `${recoverable.length} incomplete ${recoverable.length === 1 ? 'upload is' : 'uploads are'} saved on the host device. Select the same source files to resume.`;
  const list = $('#recoveryList');
  list.replaceChildren();
  for (const transfer of recoverable.slice(0, 4)) {
    const line = document.createElement('div');
    line.textContent = `${transfer.relativePath || transfer.originalName} · ${formatBytes(transfer.size)} · ${transfer.uploadedChunks.length}/${transfer.totalChunks} chunks`;
    list.appendChild(line);
  }
}

async function refreshData() {
  const [session, files, notes, transfers, clip, deviceResponse] = await Promise.all([
    api('/api/session'), api('/api/files'), api('/api/notes'), api('/api/transfers'), api('/api/clipboard'), api('/api/devices'),
  ]);
  sessionInfo = session;
  allFiles = files.files || [];
  allNotes = notes.notes || [];
  allTransfers = transfers.transfers || [];
  sharedClipboard = clip.clipboard || null;
  connectedDevices = deviceResponse.devices || [];
  $('#storageUsed').textContent = formatBytes(session.storedBytes);
  updateConnectionUI();
  renderFiles();
  renderNotes();
  renderClipboard();
  renderDevices();
  renderRecoveries();
}

function updateHostStatus(state, label) {
  const status = $('#hostStatus');
  status.classList.toggle('is-error', state === 'error');
  status.classList.toggle('is-warning', state === 'warning');
  status.querySelector('span').textContent = label;
}

function connectEventStream() {
  if (eventSource) eventSource.close();
  eventSource = new EventSource(`/api/events?key=${encodeURIComponent(sessionToken)}`);
  eventSource.addEventListener('ready', () => updateHostStatus('online', 'Connected'));
  eventSource.addEventListener('devices', (event) => {
    try { renderDevices(JSON.parse(event.data).devices || []); } catch {}
  });
  eventSource.addEventListener('clipboard', (event) => {
    try {
      sharedClipboard = JSON.parse(event.data).clipboard || null;
      renderClipboard();
    } catch {}
  });
  eventSource.addEventListener('file-added', () => refreshData().catch(() => {}));
  eventSource.addEventListener('file-deleted', () => refreshData().catch(() => {}));
  eventSource.addEventListener('note-added', () => refreshData().catch(() => {}));
  eventSource.addEventListener('note-deleted', () => refreshData().catch(() => {}));
  eventSource.onerror = () => updateHostStatus('warning', 'Reconnecting');
}

async function sendPresence() {
  const ua = navigator.userAgent || '';
  const isIPad = /iPad/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  const kind = isIPad || /Tablet/i.test(ua) ? 'tablet' : /Android|iPhone|iPod/i.test(ua) ? 'mobile' : /Windows|Macintosh|Linux/i.test(ua) ? 'desktop' : 'other';
  const result = await api('/api/presence', {
    method: 'POST',
    body: JSON.stringify({ deviceId, name: deviceName, kind }),
  });
  renderDevices(result.devices || []);
}

function openPreview(file) {
  const dialog = $('#previewDialog');
  const body = $('#previewBody');
  body.replaceChildren();
  $('#previewTitle').textContent = file.relativePath || file.originalName;
  const source = `/api/files/${encodeURIComponent(file.id)}/content?inline=1&key=${encodeURIComponent(sessionToken)}`;
  currentPreviewUrl = source;
  let element;
  if (file.mimeType.startsWith('image/')) {
    element = document.createElement('img');
    element.alt = file.originalName;
  } else if (file.mimeType.startsWith('video/')) {
    element = document.createElement('video');
    element.controls = true;
    element.playsInline = true;
  } else if (file.mimeType.startsWith('audio/')) {
    element = document.createElement('audio');
    element.controls = true;
  } else {
    element = document.createElement('iframe');
    element.title = file.originalName;
  }
  element.src = source;
  body.appendChild(element);
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
}

async function deleteFile(file) {
  if (!window.confirm(`Delete “${file.relativePath || file.originalName}” from this PocketBeam library?`)) return;
  try {
    await api(`/api/files/${encodeURIComponent(file.id)}`, { method: 'DELETE' });
    await refreshData();
    showToast('File deleted from the PocketBeam library');
  } catch (error) { showToast(error.message); }
}

function taskLoadedBytes(task) {
  let current = task.doneBytes;
  for (const value of task.inflightBytes.values()) current += value;
  return Math.min(task.file.size, current);
}

function sampleTaskSpeed(task) {
  const now = performance.now();
  const loaded = taskLoadedBytes(task);
  if (now - task.sampleAt >= 450) {
    const elapsed = (now - task.sampleAt) / 1000;
    const delta = Math.max(0, loaded - task.sampleBytes);
    const instant = delta / Math.max(elapsed, 0.001);
    task.speedBps = task.speedBps ? (task.speedBps * 0.55 + instant * 0.45) : instant;
    task.sampleAt = now;
    task.sampleBytes = loaded;
  }
  return loaded;
}

function transferStateLabel(task) {
  if (task.state === 'completed') return 'Completed';
  if (task.state === 'paused') return 'Paused';
  if (task.state === 'failed') return 'Needs retry';
  if (task.state === 'cancelled') return 'Cancelled';
  if (task.state === 'starting') return 'Preparing';
  if (task.state === 'uploading') return 'Uploading';
  if (task.state === 'finalizing') return 'Saving';
  return 'Queued';
}

function updateTransferRowProgress(task, row) {
  if (!row) return;
  const loaded = taskLoadedBytes(task);
  const percent = task.file.size === 0 ? (task.state === 'completed' ? 100 : 0) : Math.round(loaded / task.file.size * 100);
  const fill = row.querySelector('.transfer-progress-line span');
  const left = row.querySelector('.transfer-meta-progress');
  const right = row.querySelector('.transfer-meta-detail');
  if (fill) fill.style.width = `${Math.max(0, Math.min(100, task.state === 'completed' ? 100 : percent))}%`;
  if (left) left.textContent = `${formatBytes(loaded)} / ${formatBytes(task.file.size)} · ${percent}%`;
  if (right) {
    if (task.state === 'uploading' && task.speedBps > 0) {
      const remaining = Math.max(0, task.file.size - loaded);
      right.textContent = `${formatBytes(task.speedBps)}/s · ${formatDuration(remaining / task.speedBps)}`;
    } else if (task.state === 'failed') right.textContent = task.error || 'Retry available';
    else if (task.state === 'completed') right.textContent = 'Saved to the host device';
    else if (task.state === 'finalizing') right.textContent = 'Saving assembled file to the host…';
    else if (task.state === 'pausing') right.textContent = 'Finishing active chunks…';
    else if (task.state === 'paused') right.textContent = 'Waiting to resume';
    else if (task.state === 'cancelling') right.textContent = 'Stopping transfer…';
    else right.textContent = task.state === 'pending' ? 'In queue' : 'Preparing transfer';
  }
}

function updateTransferProgress(task) {
  const queue = $('#transferQueue');
  const row = Array.from(queue.children).find((item) => item.dataset.taskId === task.id);
  if (row) updateTransferRowProgress(task, row);
}

function renderTransferQueue() {
  const wrap = $('#transferQueueWrap');
  const queue = $('#transferQueue');
  wrap.hidden = transferTasks.length === 0;
  queue.replaceChildren();
  const active = transferTasks.filter((task) => ['pending', 'starting', 'uploading', 'pausing', 'finalizing', 'paused', 'failed', 'cancelling'].includes(task.state)).length;
  document.documentElement.dataset.busy = transferTasks.some((task) => ['starting', 'uploading', 'pausing', 'finalizing'].includes(task.state)) ? '1' : '';
  $('#queueSummary').textContent = `${active} active · ${transferTasks.filter((task) => task.state === 'completed').length} completed`;
  for (const task of transferTasks.slice().reverse().slice(0, 12)) {
    const row = document.createElement('article');
    row.className = 'transfer-row';
    row.dataset.taskId = task.id;
    const top = document.createElement('div');
    top.className = 'transfer-row-top';
    const icon = document.createElement('span');
    icon.className = 'file-type-icon';
    icon.innerHTML = svgIcon(task.relativePath.includes('/') ? 'folder' : 'file');
    const main = document.createElement('div');
    main.className = 'transfer-main';
    const name = document.createElement('div');
    name.className = 'transfer-name';
    name.textContent = task.file.name;
    const path = document.createElement('div');
    path.className = 'transfer-path';
    path.textContent = task.relativePath === task.file.name ? formatBytes(task.file.size) : task.relativePath;
    main.append(name, path);
    const state = document.createElement('span');
    state.className = 'transfer-state';
    state.dataset.state = task.state;
    state.textContent = transferStateLabel(task);
    top.append(icon, main, state);

    const line = document.createElement('div');
    line.className = 'transfer-progress-line';
    const fill = document.createElement('span');
    const percent = task.file.size === 0 ? (task.state === 'completed' ? 100 : 0) : Math.round(taskLoadedBytes(task) / task.file.size * 100);
    fill.style.width = `${Math.max(0, Math.min(100, task.state === 'completed' ? 100 : percent))}%`;
    line.appendChild(fill);

    const meta = document.createElement('div');
    meta.className = 'transfer-meta';
    const left = document.createElement('span');
    left.className = 'transfer-meta-progress';
    const right = document.createElement('span');
    right.className = 'transfer-meta-detail';
    meta.append(left, right);    meta.append(left, right);

    const controls = document.createElement('div');
    controls.className = 'transfer-controls';
    if (task.state === 'uploading' || task.state === 'starting') {
      const pause = document.createElement('button');
      pause.className = 'transfer-control';
      pause.type = 'button';
      pause.innerHTML = `${svgIcon('pause')} Pause`;
      pause.addEventListener('click', () => pauseTask(task));
      controls.appendChild(pause);
    } else if (task.state === 'paused') {
      const resume = document.createElement('button');
      resume.className = 'transfer-control';
      resume.type = 'button';
      resume.innerHTML = `${svgIcon('play')} Resume`;
      resume.addEventListener('click', () => resumeTask(task));
      controls.appendChild(resume);
    } else if (task.state === 'failed') {
      const retry = document.createElement('button');
      retry.className = 'transfer-control';
      retry.type = 'button';
      retry.innerHTML = `${svgIcon('refresh')} Retry`;
      retry.addEventListener('click', () => retryTask(task));
      controls.appendChild(retry);
    }
    if (!['completed', 'cancelled', 'cancelling', 'finalizing'].includes(task.state)) {
      const cancel = document.createElement('button');
      cancel.className = 'transfer-control danger';
      cancel.type = 'button';
      cancel.innerHTML = `${svgIcon('close')} Cancel`;
      cancel.addEventListener('click', () => cancelTask(task));
      controls.appendChild(cancel);
    }
    row.append(top, line, meta);
    if (controls.childElementCount) row.appendChild(controls);
    queue.appendChild(row);
    updateTransferRowProgress(task, row);
  }
}

function waitIfPaused(task) {
  if (!task.paused || task.cancelled) return Promise.resolve();
  return new Promise((resolve) => task.pauseResolvers.push(resolve));
}

function wakeTask(task) {
  for (const resolve of task.pauseResolvers.splice(0)) resolve();
}

function settlePauseWhenDrained(task) {
  if (!task.paused || task.cancelled || task.activeXhrs.size > 0) return;
  if (task.state === 'pausing' || task.state === 'starting' || task.state === 'uploading') {
    task.state = 'paused';
    renderTransferQueue();
  }
}

function pauseTask(task) {
  if (task.cancelled || ['completed', 'finalizing', 'cancelling', 'cancelled'].includes(task.state) || task.paused) return;
  task.paused = true;
  // The host only publishes fully verified chunks; aborted staged chunks
  // are discarded and retried after Resume.
  task.state = task.activeXhrs.size ? 'pausing' : 'paused';
  for (const xhr of task.activeXhrs) {
    xhr.__pocketbeamPauseAbort = true;
    xhr.abort();
  }
  renderTransferQueue();
}

function resumeTask(task) {
  if (!task.paused || task.cancelled) return;
  task.paused = false;
  task.state = 'uploading';
  wakeTask(task);
  renderTransferQueue();
}

async function deleteTaskTransfer(task) {
  if (!task.transferId) return;
  if (!task.deletePromise) {
    task.deletePromise = api(`/api/transfers/${encodeURIComponent(task.transferId)}`, { method: 'DELETE' })
      .catch((error) => {
        if (error.status !== 404) throw error;
      });
  }
  await task.deletePromise;
}

async function cancelTask(task) {
  if (['completed', 'cancelled', 'cancelling'].includes(task.state)) return;
  task.cancelled = true;
  task.paused = false;
  task.state = 'cancelling';
  wakeTask(task);
  for (const xhr of task.activeXhrs) xhr.abort();
  renderTransferQueue();

  try {
    if (task.runPromise) await task.runPromise.catch(() => {});
    await deleteTaskTransfer(task);
  } catch (error) {
    showToast(`Could not fully cancel ${task.file.name}: ${error.message}`);
  }
  task.state = 'cancelled';
  renderTransferQueue();
  showToast(`Cancelled ${task.file.name}`);
}

function retryTask(task) {
  if (task.state !== 'failed') return;
  task.cancelled = false;
  task.paused = false;
  task.state = 'pending';
  if (task.transferId) claimedTransferIds.add(task.transferId);
  task.error = '';
  task.speedBps = 0;
  task.sampleAt = performance.now();
  task.sampleBytes = task.doneBytes;
  renderTransferQueue();
  scheduleQueue();
}

function uploadChunk(task, index, blob) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    task.activeXhrs.add(xhr);
    task.inflightBytes.set(index, 0);
    xhr.open('PUT', `/api/transfers/${encodeURIComponent(task.transferId)}/chunks/${index}`, true);
    xhr.setRequestHeader('Authorization', `Bearer ${sessionToken}`);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable) {
        task.inflightBytes.set(index, event.loaded);
        sampleTaskSpeed(task);
        updateTransferProgress(task);
      }
    });
    xhr.addEventListener('load', () => {
      task.activeXhrs.delete(xhr);
      task.inflightBytes.delete(index);
      settlePauseWhenDrained(task);
      let payload = {};
      try { payload = JSON.parse(xhr.responseText || '{}'); } catch {}
      if (xhr.status >= 200 && xhr.status < 300) resolve(payload);
      else reject(new Error(payload.error || `Chunk upload failed (${xhr.status}).`));
    });
    xhr.addEventListener('error', () => {
      task.activeXhrs.delete(xhr);
      task.inflightBytes.delete(index);
      settlePauseWhenDrained(task);
      reject(new Error('Network interrupted. Retry this transfer to continue.'));
    });
    xhr.addEventListener('abort', () => {
      task.activeXhrs.delete(xhr);
      task.inflightBytes.delete(index);
      settlePauseWhenDrained(task);
      const wasPaused = Boolean(xhr.__pocketbeamPauseAbort && task.paused && !task.cancelled);
      const error = new Error(wasPaused ? 'Upload paused.' : 'Transfer cancelled.');
      error.code = wasPaused ? 'UPLOAD_PAUSED' : 'UPLOAD_ABORTED';
      reject(error);
    });
    xhr.send(blob);
  });
}

async function uploadChunkWithRetry(task, index, blob) {
  let failures = 0;
  let lastError;
  while (failures < 3) {
    if (task.cancelled) throw new Error('Transfer cancelled.');
    await waitIfPaused(task);
    if (task.cancelled) throw new Error('Transfer cancelled.');
    try {
      await uploadChunk(task, index, blob);
      return;
    } catch (error) {
      if (task.cancelled) throw error;
      // A user pause is not a failed attempt. Wait for Resume and retry this
      // exact chunk without consuming the transient-network retry budget.
      if (task.paused || error.code === 'UPLOAD_PAUSED') {
        await waitIfPaused(task);
        if (task.cancelled) throw new Error('Transfer cancelled.');
        continue;
      }
      lastError = error;
      failures += 1;
      if (failures < 3) await new Promise((resolve) => setTimeout(resolve, 350 * failures));
    }
  }
  throw lastError || new Error('Chunk upload failed.');
}

function matchesPendingTransfer(transfer, file, relativePath) {
  return transfer.originalName === file.name
    && (transfer.relativePath || transfer.originalName) === relativePath
    && Number(transfer.size) === Number(file.size)
    && Number(transfer.lastModified || 0) === Number(file.lastModified || 0);
}

async function prepareTransfer(task) {
  if (task.transferId) {
    claimedTransferIds.add(task.transferId);
    try {
      const existing = await api(`/api/transfers/${encodeURIComponent(task.transferId)}`);
      if (task.cancelled) throw new Error('Transfer cancelled.');
      task.doneChunks = new Set(existing.transfer.uploadedChunks || []);
      task.chunkSize = existing.transfer.chunkSize;
      return existing.transfer;
    } catch (error) {
      if (!/not found/i.test(error.message)) throw error;
      claimedTransferIds.delete(task.transferId);
      task.transferId = null;
    }
  }

  const latest = await api('/api/transfers');
  if (task.cancelled) throw new Error('Transfer cancelled.');
  allTransfers = latest.transfers || [];
  const match = allTransfers.find((transfer) => !claimedTransferIds.has(transfer.id)
    && matchesPendingTransfer(transfer, task.file, task.relativePath));
  if (match) {
    task.transferId = match.id;
    claimedTransferIds.add(match.id);
    const existing = await api(`/api/transfers/${encodeURIComponent(match.id)}`);
    if (task.cancelled) throw new Error('Transfer cancelled.');
    task.doneChunks = new Set(existing.transfer.uploadedChunks || []);
    task.chunkSize = existing.transfer.chunkSize;
    return existing.transfer;
  }
  const created = await api('/api/transfers', {
    method: 'POST',
    body: JSON.stringify({
      name: task.file.name,
      relativePath: task.relativePath,
      size: task.file.size,
      mimeType: task.file.type || 'application/octet-stream',
      lastModified: task.file.lastModified || 0,
    }),
  });
  task.transferId = created.transfer.id;
  if (task.cancelled) throw new Error('Transfer cancelled.');
  task.chunkSize = created.transfer.chunkSize;
  task.doneChunks = new Set();
  return created.transfer;
}

async function uploadMissingChunks(task, transfer) {
  task.totalChunks = transfer.totalChunks;
  task.chunkSize = transfer.chunkSize;
  task.doneChunks = new Set(transfer.uploadedChunks || []);
  task.doneBytes = Array.from(task.doneChunks).reduce((sum, index) => sum + Math.min(task.chunkSize, task.file.size - index * task.chunkSize), 0);
  task.state = task.paused ? 'paused' : 'uploading';
  renderTransferQueue();

  let cursor = 0;
  const missing = Array.from({ length: task.totalChunks }, (_, index) => index).filter((index) => !task.doneChunks.has(index));
  const worker = async () => {
    while (cursor < missing.length) {
      await waitIfPaused(task);
      if (task.cancelled) throw new Error('Transfer cancelled.');
      const index = missing[cursor++];
      const start = index * task.chunkSize;
      const end = Math.min(task.file.size, start + task.chunkSize);
      const blob = task.file.slice(start, end);
      await uploadChunkWithRetry(task, index, blob);
      if (!task.cancelled) {
        task.doneChunks.add(index);
        task.doneBytes += blob.size;
        task.inflightBytes.delete(index);
        updateTransferProgress(task);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, Math.max(1, missing.length)) }, () => worker()));
}

async function completeTransferWithRecovery(task) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await waitIfPaused(task);
    if (task.cancelled) throw new Error('Transfer cancelled.');
    try {
      return await api(`/api/transfers/${encodeURIComponent(task.transferId)}/complete`, { method: 'POST' });
    } catch (error) {
      if (error.status !== 409 || !Array.isArray(error.payload?.missingChunks)) throw error;
      // Re-read the host's authoritative chunk list, then resend only the
      // chunks it still lacks. This also repairs clients that lost an upload
      // response after the server had already accepted the chunk.
      const state = await api(`/api/transfers/${encodeURIComponent(task.transferId)}`);
      const transfer = state.transfer;
      const uploaded = new Set(transfer.uploadedChunks || []);
      transfer.uploadedChunks = [...uploaded];
      await uploadMissingChunks(task, transfer);
    }
  }
  throw new Error('The host still reports missing chunks after three recovery attempts. Select the same source file to retry.');
}

async function runTask(task) {
  task.state = 'starting';
  task.error = '';
  task.startedAt = performance.now();
  task.sampleAt = task.startedAt;
  task.sampleBytes = task.doneBytes;
  renderTransferQueue();
  try {
    const transfer = await prepareTransfer(task);
    if (task.cancelled) throw new Error('Transfer cancelled.');
    await uploadMissingChunks(task, transfer);
    await waitIfPaused(task);
    if (task.cancelled) throw new Error('Transfer cancelled.');
    task.state = 'finalizing';
    renderTransferQueue();
    await completeTransferWithRecovery(task);
    task.state = 'completed';
    if (task.transferId) claimedTransferIds.delete(task.transferId);
    task.doneBytes = task.file.size;
    task.inflightBytes.clear();
    renderTransferQueue();
    await refreshData().catch(() => {});
  } catch (error) {
    for (const xhr of task.activeXhrs) xhr.abort();
    task.inflightBytes.clear();
    if (task.cancelled) {
      await deleteTaskTransfer(task).catch(() => {});
      task.state = 'cancelled';
    } else {
      task.state = 'failed';
      task.error = error.message || 'Transfer failed';
    }
    if (task.transferId) claimedTransferIds.delete(task.transferId);
    renderTransferQueue();
    if (!task.cancelled) showToast(`${task.file.name}: ${task.error}`);
  }
}

async function scheduleQueue() {
  if (queueRunning) return;
  queueRunning = true;
  const worker = async () => {
    while (true) {
      const task = transferTasks.find((item) => item.state === 'pending');
      if (!task) return;
      const runPromise = runTask(task);
      task.runPromise = runPromise;
      try { await runPromise; }
      finally { if (task.runPromise === runPromise) task.runPromise = null; }
    }
  };
  try { await Promise.all([worker(), worker()]); }
  finally {
    queueRunning = false;
    if (transferTasks.some((task) => task.state === 'pending')) scheduleQueue();
  }
}

function uploadFiles(fileList) {
  const uploads = Array.from(fileList || []).map((entry) => {
    if (entry && typeof File !== 'undefined' && entry.file instanceof File && typeof entry.relativePath === 'string') return entry;
    return { file: entry, relativePath: entry?.webkitRelativePath || entry?.name || 'file' };
  });
  if (!uploads.length) return;
  if (uploads.length > 250) {
    showToast('Choose up to 250 files at a time.');
    return;
  }
  const maxFileBytes = sessionInfo?.maxFileBytes;
  const tooLarge = Number.isFinite(maxFileBytes)
    ? uploads.find(({ file }) => file.size > maxFileBytes)
    : null;
  if (tooLarge) {
    showToast(`${tooLarge.file.name} exceeds the ${formatBytes(maxFileBytes)} per-file limit.`);
    return;
  }
  for (const { file, relativePath } of uploads) {
    transferTasks.push({
      id: createId(), file, relativePath,
      state: 'pending', paused: false, cancelled: false,
      transferId: null, chunkSize: sessionInfo?.chunkSize || 4 * 1024 * 1024,
      totalChunks: 0, doneChunks: new Set(), doneBytes: 0,
      inflightBytes: new Map(), activeXhrs: new Set(), pauseResolvers: [],
      runPromise: null, deletePromise: null,
      speedBps: 0, sampleAt: performance.now(), sampleBytes: 0, error: '',
    });
  }
  renderTransferQueue();
  scheduleQueue();
  fileInput.value = '';
  folderInput.value = '';
}

async function collectDirectoryFiles(directoryHandle, relativeRoot, output) {
  for await (const entry of directoryHandle.values()) {
    if (entry.kind === 'file') {
      const file = await entry.getFile();
      output.push({ file, relativePath: `${relativeRoot}/${entry.name}` });
    } else if (entry.kind === 'directory') {
      await collectDirectoryFiles(entry, `${relativeRoot}/${entry.name}`, output);
    }
  }
}

async function chooseFolder() {
  // File System Access API is the cleanest native directory picker where a
  // secure-context browser provides it. LAN HTTP usually falls through to
  // the directory input below.
  if (window.isSecureContext && typeof window.showDirectoryPicker === 'function') {
    try {
      const directory = await window.showDirectoryPicker({ mode: 'read' });
      const uploads = [];
      await collectDirectoryFiles(directory, directory.name, uploads);
      if (!uploads.length) return showToast('That folder does not contain any files.');
      uploadFiles(uploads);
      return;
    } catch (error) {
      if (error?.name === 'AbortError') return;
      showToast(`Folder picker unavailable: ${error.message || 'use the browser folder picker instead'}`);
      return;
    }
  }
  if (!('webkitdirectory' in folderInput)) {
    showToast('This browser can’t choose folders. Choose files individually, or try a desktop browser.');
    return;
  }
  folderInput.click();
}

function handleFolderSelection(fileList) {
  const files = Array.from(fileList || []);
  if (!files.length) return;
  // Some Android browser/file-picker combinations ignore webkitdirectory and
  // return a flat file selection. Do not silently discard the folder paths.
  if (files.some((file) => !file.webkitRelativePath)) {
    folderInput.value = '';
    showToast('That was a file picker, not a folder picker. Nothing was uploaded. Choose files individually, or try a desktop browser.');
    return;
  }
  uploadFiles(files);
}

async function shareClipboard(event) {
  event.preventDefault();
  const input = $('#clipboardInput');
  const text = input.value;
  if (!text.trim()) return showToast('Paste some text before sharing.');
  const button = $('#shareClipboardButton');
  button.disabled = true;
  try {
    const result = await api('/api/clipboard', {
      method: 'POST',
      body: JSON.stringify({ text, deviceId, deviceName }),
    });
    sharedClipboard = result.clipboard;
    renderClipboard();
    input.value = '';
    $('#clipboardCharacters').textContent = '0 / 12,000';
    showToast('Shared with connected devices');
  } catch (error) { showToast(error.message); }
  finally { button.disabled = false; }
}

async function boot() {
  if (!sessionToken) return showPairGate();
  try {
    await refreshData();
    $('#pairGate').hidden = true;
    $('#deviceNameInput').value = deviceName;
    updateHostStatus('online', 'Connected');
    connectEventStream();
    await sendPresence();
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    heartbeatTimer = setInterval(() => sendPresence().catch(() => {}), 15000);
  } catch (error) {
    updateHostStatus('error', 'Pair device');
    if (/not paired|session key|401/i.test(error.message)) {
      localStorage.removeItem(tokenStorageKey);
      sessionToken = '';
      showPairGate();
    } else showToast(error.message);
  }
}

$('#pairForm').addEventListener('submit', (event) => {
  event.preventDefault();
  acceptPairingKey($('#pairKeyInput').value);
});
$('#pairQrScanButton').addEventListener('click', startPairQrScanner);
$('#pairQrPhotoButton').addEventListener('click', () => {
  if (typeof window.BarcodeDetector !== 'function') {
    showToast('This browser cannot decode QR images. Use your camera app to open the pairing link, or paste the session key.');
    return;
  }
  $('#pairQrImageInput').click();
});
$('#pairQrStopButton').addEventListener('click', stopPairQrScanner);
$('#pairQrImageInput').addEventListener('change', (event) => scanPairQrImage(event.target.files?.[0]));
$('#copyConnectButton').addEventListener('click', () => copyText(pairedUrl()));
$('#networkAddressSelect').addEventListener('change', (event) => {
  selectedLanAddress = event.target.value;
  updateConnectionUI();
  showToast(`Pairing QR updated for ${selectedLanAddress}`);
});
$('#refreshButton').addEventListener('click', () => refreshData().then(() => { updateHostStatus('online', 'Connected'); showToast('Session refreshed'); }).catch((error) => showToast(error.message)));
$('#fileSearch').addEventListener('input', renderFiles);
$('#clipboardForm').addEventListener('submit', shareClipboard);
$('#clipboardInput').addEventListener('input', (event) => { $('#clipboardCharacters').textContent = `${event.target.value.length.toLocaleString()} / 12,000`; });
$('#deviceNameForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const value = $('#deviceNameInput').value.trim();
  if (!value) return showToast('Enter a device name first.');
  deviceName = [...value].slice(0, 36).join('');
  localStorage.setItem(deviceNameStorageKey, deviceName);
  try { await sendPresence(); showToast('Device name updated'); }
  catch (error) { showToast(error.message); }
});
$('#clearCompletedButton').addEventListener('click', () => {
  for (let index = transferTasks.length - 1; index >= 0; index -= 1) {
    if (['completed', 'cancelled'].includes(transferTasks[index].state)) transferTasks.splice(index, 1);
  }
  renderTransferQueue();
});
$('#resumeExistingButton').addEventListener('click', () => fileInput.click());
$('#closePreview').addEventListener('click', () => $('#previewDialog').close());
$('#previewDialog').addEventListener('close', () => { $('#previewBody').replaceChildren(); currentPreviewUrl = null; });
$('#browseFilesButton').addEventListener('click', (event) => { event.stopPropagation(); fileInput.click(); });
$('#browseFolderButton').addEventListener('click', (event) => { event.stopPropagation(); chooseFolder(); });
dropzone.addEventListener('click', (event) => { if (!event.target.closest('button')) fileInput.click(); });
fileInput.addEventListener('change', () => uploadFiles(fileInput.files));
folderInput.addEventListener('change', () => handleFolderSelection(folderInput.files));
if (!('webkitdirectory' in folderInput) && !(window.isSecureContext && typeof window.showDirectoryPicker === 'function')) {
  $('#folderPickerNote').textContent = 'This browser can’t choose folders. You can still select individual files.';
}
for (const eventName of ['dragenter', 'dragover']) dropzone.addEventListener(eventName, (event) => { event.preventDefault(); dropzone.classList.add('dragging'); });
for (const eventName of ['dragleave', 'drop']) dropzone.addEventListener(eventName, (event) => { event.preventDefault(); dropzone.classList.remove('dragging'); });
dropzone.addEventListener('drop', (event) => uploadFiles(event.dataTransfer?.files));
dropzone.addEventListener('keydown', (event) => {
  if (event.target !== dropzone || !['Enter', ' '].includes(event.key)) return;
  event.preventDefault();
  fileInput.click();
});

function initSectionNavigation() {
  const links = [...document.querySelectorAll('[data-section-link]')];
  const sectionIds = [...new Set(links.map((link) => link.dataset.sectionLink))];
  const sections = sectionIds.map((id) => document.getElementById(id)).filter(Boolean);
  function activate(id) {
    for (const link of links) {
      const active = link.dataset.sectionLink === id;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }
  for (const link of links) link.addEventListener('click', () => activate(link.dataset.sectionLink));
  if ('IntersectionObserver' in window && sections.length) {
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio);
      if (visible[0]) activate(visible[0].target.id);
    }, { rootMargin: '-18% 0px -62% 0px', threshold: [0, 0.2, 0.5, 0.8] });
    sections.forEach((section) => observer.observe(section));
  }
}
initSectionNavigation();

if (window.matchMedia && window.matchMedia('(max-width: 860px)').matches) {
  const pairSection = document.getElementById('pairSection');
  if (pairSection) pairSection.open = false;
}

document.addEventListener('keydown', (event) => {
  const target = event.target;
  const typing = target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
  if (event.key === '/' && !typing && !event.ctrlKey && !event.metaKey && !event.altKey) {
    event.preventDefault();
    $('#fileSearch').focus();
  }
});

if ('serviceWorker' in navigator && (location.hostname === '127.0.0.1' || location.hostname === 'localhost' || location.protocol === 'https:')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

boot();
