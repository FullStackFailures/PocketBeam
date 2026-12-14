<div align="center">
  <img src="public/icon.svg" alt="PocketBeam" width="88" height="88">
  <h1>PocketBeam</h1>
  <p><strong>Your devices. Your files. Your network.</strong></p>
  <p>Move files, folders and text between Windows, Linux, macOS, Android, iPhone, iPad and other modern browsers — directly over your local network.</p>
  <p>
    <a href="https://github.com/FullStackFailures/PocketBeam/actions/workflows/test.yml"><img src="https://github.com/FullStackFailures/PocketBeam/actions/workflows/test.yml/badge.svg" alt="Cross-platform tests"></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT License"></a>
    <img src="https://img.shields.io/badge/runtime%20dependencies-none-brightgreen" alt="No runtime npm dependencies">
  </p>
</div>

---

## What is PocketBeam?

PocketBeam 3.2.1 is a private, host-based file-transfer workspace. One device runs the Node.js server and stores the library; other devices join from a browser on the same Wi-Fi network or personal hotspot.

Send files and folders, resume interrupted uploads, browse and download the host library, preview supported file types, and share text or links. Files stay on the host device — PocketBeam does not upload them to a PocketBeam cloud service.

**No account, cloud drive, subscription or remote file relay is required.**

## The workspace

PocketBeam 3.2.1 hardens Windows transfer-manifest writes: writes to the same manifest are serialized, flushed to disk, and retried when Windows temporarily denies an atomic rename. Upload progress now updates existing transfer rows rather than rebuilding their controls, keeping Pause and Cancel clickable while a file is moving.


The redesigned single-page interface is organised around four sections in the top navigation:

- **Send:** drag and drop files, choose files or supported folders, and monitor the transfer queue.
- **Library:** search, preview, download or delete files stored on the host.
- **Devices:** see the session owner and currently connected browsers, choose a LAN adapter, and open the pairing QR/link.
- **Text:** share text or links with connected browsers and save notes on the host.

The interface uses locally bundled Bricolage Grotesque, Geist and Geist Mono fonts. It supports device-default, light and dark appearance modes; the chosen appearance is stored per browser.

## Host and connected-device roles

| Role | What it does | Supported platforms |
| --- | --- | --- |
| **Session owner** | Runs the local PocketBeam server and is identified by opening PocketBeam from the same device through its localhost address. | Windows, Linux, macOS, Android with Termux |
| **Connected device** | Opens the host's pairing link and can upload, download, preview, and share text. | Desktop browsers, Android browsers, iPhone/iPad Safari |

The Devices section labels the local browser as **Owner of this session** and labels other browsers **Connected device 1**, **Connected device 2**, and so on, in connection order. The role labels identify devices; they do not create separate permission levels. Every paired device currently has the same access to the shared workspace.

| Platform | Run as host | Connect as a device | Recommended start |
| --- | --- | --- | --- |
| Windows 10/11 | Yes | Yes | Double-click `Start-PocketBeam.bat` |
| Linux (x64 / ARM64) | Yes | Yes | `bash start-pocketbeam.sh` |
| macOS (Intel / Apple silicon) | Yes | Yes | `bash start-pocketbeam.sh` |
| Android | Yes, with Termux | Yes | Run the Android installer below |
| iPhone / iPad | No | Yes, in Safari | Scan the host QR code or open its pairing link |

**iPhone and iPad are connected devices, not hosts.** Start the host on Windows, Linux/macOS, or Android; then connect from Safari. iOS does not provide a supported way for this Node.js service to run as a persistent local-network host from Safari.

---

## Start PocketBeam

### Windows — one-click start

1. Download the repository with **Code → Download ZIP** and extract it.
2. Open the extracted folder and double-click `Start-PocketBeam.bat`.
3. On first use, the launcher downloads a user-local Node.js LTS runtime if Node.js 22 or newer is not already installed. Administrator access is not required.
4. The browser opens. Keep the launcher window open while the session is in use.

When Windows Firewall asks, allow Node.js on **Private networks** for a trusted network. If the prompt was dismissed, run PowerShell as Administrator in the project folder and execute:

```powershell
.\scripts\allow-windows-firewall.ps1
```

The helper restricts inbound access to `LocalSubnet`; it does not open PocketBeam to the public internet.

### Linux — one-command start

```bash
bash start-pocketbeam.sh
```

The launcher can install a user-local Node.js LTS runtime when Node.js 22 or newer is unavailable. It does not use `sudo` or change system-wide packages.

### macOS — one-command start

```bash
bash start-pocketbeam.sh
```

The launcher supports Intel and Apple silicon Macs and can install a user-local Node.js LTS runtime when needed.

### Android — guided Termux setup

1. Install Termux from a trusted, current Termux distribution.
2. Open Termux and run:

```bash
curl -fsSL https://raw.githubusercontent.com/FullStackFailures/PocketBeam/main/scripts/install-android.sh | bash
```

3. Grant Termux shared-storage access when Android asks. Received files are stored in the PocketBeam data folder, visible from Android file-management apps.
4. Keep Termux open while transferring. Android may pause background apps; keeping Termux in the foreground improves reliability during large transfers.

Start PocketBeam again later:

```bash
bash ~/PocketBeam/scripts/start-android.sh
```

Update the application files without deleting the library:

```bash
bash ~/PocketBeam/scripts/update-android.sh
```

### iPhone and iPad — connect with Safari

1. Start PocketBeam on a Windows, Linux/macOS or Android host.
2. Connect the iPhone/iPad to the same Wi-Fi or hotspot.
3. Scan the host QR code or open the pairing link in Safari.
4. Use **Choose files** to send documents or photos. Safari's download controls can save received files into the Files app.

Folder selection varies by browser. Select files individually when Safari does not offer a folder picker.

---

## Pair devices and manage sessions

When the host starts, the terminal shows the localhost URL, LAN pairing URL(s), session key and data folder. The host workspace also displays a QR code and copyable link under **Devices → Add a device**. The QR is generated locally and contains the current host's pairing URL.

A connected device can join by opening that link or by entering the session key. The pairing screen also includes **Scan QR code** for live camera scanning and **Take photo of QR** for a camera/photo-picker fallback. QR-image decoding requires browser `BarcodeDetector` support. The phone's camera app can also scan the host QR and open the pairing link directly. Pasting the key remains available in every browser.

### Every host restart creates a new session

Each PocketBeam server process creates a fresh random session key and a new session ID. Restarting PocketBeam invalidates the previous key; connected browsers detect the expired key on their next authenticated check and show the pairing screen again. Scan the new host QR code or enter the new session key to rejoin.

The library and unfinished transfer data are stored separately from the session key, so restarting the server does not intentionally delete files or partial uploads.

All devices must be able to reach the host over the same local network. Guest Wi-Fi, access-point isolation or client isolation may prevent device-to-device connections.

---

## Features

- **Multi-file transfers:** upload several files from modern desktop and mobile browsers.
- **Resumable uploads:** files are transferred in 4 MiB chunks, with up to three chunks uploaded in parallel per file. Interrupted transfers can continue when the same source files are selected again.
- **Pause and resume:** Pause stops scheduling new chunks and aborts active chunk requests. The host discards incomplete staged chunks; Resume retries those chunks while keeping already verified chunks.
- **Recovery checks:** the client re-reads the host's confirmed chunk list and retries any chunks the host reports as missing before it marks a transfer complete. Completion requests are idempotent, so retrying after a lost response does not create a duplicate library file.
- **Atomic chunk storage:** chunks are staged under temporary names and published only after their full size is verified, so a status refresh cannot delete a partially written chunk. Assembly checkpoints preserve the verified prefix while reclaiming source chunks in 16-chunk batches; only the active batch needs temporary extra space.
- **Folder uploads:** supported directory pickers preserve relative folder paths. Unsupported browsers can still upload individual files.
- **Transfer queue:** two file-level workers process pending files; each file can use up to three parallel chunk uploads. Queue controls include pause, resume, retry and cancel.
- **Large files:** no application-level file-size limit is enabled by default. Actual limits are available storage, filesystem constraints and browser capabilities. `MAX_FILE_MB` can set an optional cap.
- **File library:** search, preview supported formats, download and delete files stored on the host.
- **HTTP Range downloads:** compatible media players can seek within supported files.
- **Connected-device presence:** see browsers active in the current session. This is not a scan of every device on the Wi-Fi network.
- **Shared clipboard:** send text or links to connected browsers; recipients choose when to copy it.
- **Saved notes:** store text and links on the host across server restarts.
- **Local QR pairing:** no third-party QR service is used.
- **Progressive Web App shell:** the application shell can be cached on supported secure origins. API requests and file content are not cached by the service worker.

## Where your files are stored

New installations use a per-user data folder:

| Host platform | Default data folder |
| --- | --- |
| Windows | `%LOCALAPPDATA%\PocketBeam\data` |
| Linux | `$XDG_DATA_HOME/pocketbeam/data`, or `~/.local/share/pocketbeam/data` |
| macOS | `~/Library/Application Support/PocketBeam/data` |
| Android / Termux | `~/storage/shared/PocketBeam/data` when shared storage is available |

**Upgrades preserve existing libraries.** If a previous installation already contains files, metadata, notes or unfinished transfers under the repository's `data/` directory, PocketBeam continues using that legacy location.

To choose another location, set `POCKETBEAM_DATA_DIR` before starting the host.

**Windows PowerShell**

```powershell
$env:POCKETBEAM_DATA_DIR = "D:\PocketBeamData"
.\Start-PocketBeam.bat
```

**Linux / macOS**

```bash
POCKETBEAM_DATA_DIR="$HOME/PocketBeamData" bash start-pocketbeam.sh
```

Do not delete an old data directory until you have confirmed that the files and notes are visible in the active library.

---

## Privacy and security

PocketBeam is a local-network convenience tool, not an internet-facing file server.

- Files, notes, presence and clipboard data stay on the host. PocketBeam has no cloud relay, analytics SDK, AI API or telemetry service.
- There is no account system. The random session key is the bearer credential for the current workspace.
- Anyone with the current pairing link or session key can list, upload, download and delete shared files and notes. Share it only with people you trust.
- The **Owner** and **Connected device** labels are descriptive only; connected devices have the same capabilities as the owner browser.
- Local transfers use HTTP, not HTTPS. A person able to monitor the same network may be able to observe the pairing link, clipboard text or transferred content.
- Use a trusted private Wi-Fi network or hotspot. **Never port-forward PocketBeam or expose it directly to the public internet.**
- Stop the host when finished. Restarting it creates a new key and session ID.

Read [SECURITY.md](SECURITY.md) for the security model and [PRIVACY.md](PRIVACY.md) for data handling.

---

## Troubleshooting

**The pairing link does not open on another device**

- Make sure both devices are on the same Wi-Fi or hotspot.
- In **Devices → Network adapter**, select the adapter used by the phone. For Windows Mobile Hotspot / Internet Connection Sharing, `192.168.137.1` may be the correct address; for normal router Wi-Fi, choose the physical Wi-Fi adapter instead.
- Guest Wi-Fi, AP isolation and client isolation can block local connections even when the devices show the same network name.
- Allow Node.js through Windows Defender Firewall on a trusted network. The included helper limits the rule to `LocalSubnet`.

**The browser says the device is not paired, or the session key stopped working**

- The host may have restarted. The previous key is intentionally invalid. Scan the latest QR code or paste the new key printed in the host terminal.
- A connected browser shows the pairing screen after its next authenticated check. This normally occurs within the 15-second presence heartbeat interval.

**The QR scanner cannot open the camera**

- Allow camera access when the browser requests it.
- Many browsers restrict live camera access on local HTTP addresses. Use **Take photo of QR** when image decoding is supported, scan with the phone's camera app to open the pairing link, or paste the session key.
- QR image decoding requires the browser's `BarcodeDetector` support. Manual key entry remains available.

**A transfer pauses, fails or asks to select the file again**

- Keep the host process and the source browser open.
- Select the same source file to continue its verified chunks; the filename/path, size and last-modified time must match the pending transfer.
- Make sure the host has enough free storage for the incoming file and one assembly batch. PocketBeam checkpoints synced groups of 16 chunks; after a checkpoint, their source chunks can be reclaimed. If assembly stops, the last durable checkpoint is reused and the active batch is retained for retry.
- If the host reports missing chunks, PocketBeam rechecks and retries those chunks automatically before reporting a final failure.
- Pause stops new chunk scheduling, aborts in-flight requests, and retries interrupted chunks after Resume; already verified chunks remain saved. Cancel stops the workers and removes the incomplete transfer from the host.
- On Windows, PocketBeam retries short-lived manifest rename locks. Repeated file-access errors should be checked against host data-folder permissions and Windows Security / antivirus activity.

**Folder selection is unavailable**

- Select files individually, or use a current desktop browser with directory-picker support.
- iPhone/iPad folder support varies; individual file selection remains available.

**The browser does not open automatically**

- Copy the localhost URL printed in the host terminal and open it manually.
- Linux desktops need a default browser handler such as `xdg-open`.

---

## For developers

PocketBeam uses Node.js built-in modules on the server and vanilla browser JavaScript. It has no runtime npm dependencies and no build step.

### Requirements

- Node.js 22 or newer
- Git (optional; used for cloning and the Android updater)
- A modern browser

### Run from source

```bash
git clone https://github.com/FullStackFailures/PocketBeam.git
cd PocketBeam
npm test
npm start
```

Set `POCKETBEAM_AUTO_OPEN=1` to ask the server to open the host browser after startup. `POCKETBEAM_DATA_DIR` selects a custom data location. `MAX_FILE_MB` optionally limits the maximum size of an individual file.

### Project structure

```text
PocketBeam/
├── server.js
├── public/
│   ├── index.html
│   ├── app.js
│   ├── styles.css
│   ├── theme-init.js
│   ├── sw.js
│   ├── fonts/
│   └── vendor/
│       └── qrcode-generator.js
├── scripts/
├── test/
├── CHANGELOG.md
└── README.md
```

Run `npm test` before submitting changes. CI tests Node.js 22, 24 and 26 on Windows, Linux and macOS.

## License

PocketBeam is released under the MIT License. See [LICENSE](LICENSE). The vendored QR generator and bundled fonts retain their respective third-party licenses; see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
