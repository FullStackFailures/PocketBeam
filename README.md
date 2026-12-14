<div align="center">
  <img src="public/icon.svg" alt="PocketBeam" width="88" height="88">
  <h1>PocketBeam</h1>
  <p><strong>Your devices. Your files. Your network.</strong></p>
  <p>Move files, folders and text between Windows, Linux, Android, iPhone, iPad and other modern browsers — without uploading them to a cloud service.</p>
  <p>
    <a href="https://github.com/FullStackFailures/PocketBeam/actions/workflows/test.yml"><img src="https://github.com/FullStackFailures/PocketBeam/actions/workflows/test.yml/badge.svg" alt="Cross-platform tests"></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT License"></a>
    <img src="https://img.shields.io/badge/runtime%20dependencies-none-brightgreen" alt="No runtime npm dependencies">
  </p>
</div>

---

## What is PocketBeam?

**PocketBeam 3.0** is designed for everyday use across desktop and mobile devices, with guided setup for hosts and QR-based pairing for connected devices.

PocketBeam turns one of your devices into a private file-transfer hub. Start the host on a computer or Android phone, then open a pairing link from the other devices on the same Wi-Fi network or personal hotspot.

You can send files from a browser, keep folder paths where the browser supports folder selection, resume interrupted transfers, download files on another device, and share text through a live clipboard.

**No account. No cloud drive. No subscription. No remote upload.** The host stores the library on its own disk.

## Choose the device you are using

PocketBeam has two roles:

- **Host:** runs the PocketBeam server and stores the shared library.
- **Connected device:** opens the host's pairing link in a browser to upload, download, preview, or share text.

| Platform | Run as host | Connect as a device | Easiest way to start |
| --- | --- | --- | --- |
| Windows 10/11 | Yes | Yes | Double-click `Start-PocketBeam.bat` |
| Linux (x64 / ARM64) | Yes | Yes | Run `bash start-pocketbeam.sh` |
| macOS (Intel / Apple silicon) | Yes | Yes | Run `bash start-pocketbeam.sh` |
| Android | Yes, with Termux | Yes, in a browser | Run the Android installer command below |
| iPhone / iPad | **Not supported as a host** | Yes, in Safari | Scan the host QR code or open its link |

**iPhone and iPad are supported as connected devices.** iOS does not provide a supported way for this Node.js service to run as a persistent local-network host from Safari. Start the host on Windows, Linux/macOS, or Android, then connect from Safari.

---

## Start PocketBeam

### Windows — one-click start

1. Download the repository using **Code → Download ZIP**.
2. Extract the ZIP to a folder you can write to, such as Documents.
3. Open the extracted folder.
4. Double-click **`Start-PocketBeam.bat`**.
5. On first use, PocketBeam downloads a user-local Node.js LTS runtime if Node.js 22 or newer is not already installed. No administrator access is required.
6. Your browser opens automatically. Keep the launcher window open while PocketBeam is in use.

When Windows Firewall asks, allow PocketBeam on **Private networks** for a trusted home network.

If you dismissed the prompt, or Windows classifies your Wi-Fi / mobile-hotspot connection as **Public**, start PocketBeam and keep it running. Open PowerShell **as Administrator** in the project folder, then run:

```powershell
.\scripts\allow-windows-firewall.ps1
```

The helper detects the Node.js process listening on PocketBeam's port and creates a rule for that executable. The rule applies across Windows network profiles but is restricted to **LocalSubnet** addresses only; it does not open the port to the public internet.

### Linux — one-command start

1. Download and extract the repository ZIP, or clone it.
2. Open a terminal in the extracted folder.
3. Run:

```bash
bash start-pocketbeam.sh
```

If Node.js 22 or newer is not installed, the launcher downloads the current Node.js LTS runtime into your user cache. It does not use `sudo` or change system-wide packages.

The launcher opens your browser when a desktop browser is available. Keep the terminal open while transferring files.

### macOS — one-command start

Download and extract the repository, open Terminal in the folder, then run:

```bash
bash start-pocketbeam.sh
```

The launcher supports Intel and Apple silicon Macs and can download a user-local Node.js LTS runtime when needed.

### Android — guided Termux setup

PocketBeam can run as an Android host through Termux.

1. Install Termux from a trusted, current Termux distribution.
2. Open Termux.
3. Paste this command:

```bash
curl -fsSL https://raw.githubusercontent.com/FullStackFailures/PocketBeam/main/scripts/install-android.sh | bash
```

4. When Android asks, allow Termux to access shared storage. This lets PocketBeam store received files in a folder visible from the Android Files app.
5. The installer sets up Git and Node.js, downloads PocketBeam, and starts the host.

To start PocketBeam again later:

```bash
bash ~/PocketBeam/scripts/start-android.sh
```

To update the application files without deleting the library:

```bash
bash ~/PocketBeam/scripts/update-android.sh
```

Keep Termux open while transferring. Android may pause background apps to save battery; keep Termux in the foreground during large transfers and exclude it from battery optimisation when your device supports that setting.

### iPhone and iPad — connect with Safari

1. Start PocketBeam on a Windows, Linux/macOS, or Android host.
2. Connect the iPhone/iPad to the same Wi-Fi network or hotspot.
3. Scan the QR code displayed by PocketBeam, or open the pairing link shared by the host.
4. Open the link in Safari.
5. Use **Choose files** to select documents or photos. Downloaded files can be saved through Safari's download controls into the Files app.

iPhone and iPad are connected devices, not hosts. Folder selection depends on browser support; select files individually when Safari does not expose a folder picker.

---

## Update PocketBeam

- **Git clone:** open a terminal in the PocketBeam folder and run `git pull --ff-only origin main`.
- **Windows/Linux/macOS ZIP download:** download the latest ZIP, extract the new application files over the existing PocketBeam application folder, and keep the existing `data/` directory. Do not delete the old folder before confirming that your library is visible after the update.
- **Android / Termux:** run `bash ~/PocketBeam/scripts/update-android.sh`, then start PocketBeam again.

Application updates do not intentionally delete the library. Keep a separate backup of important files before upgrading any file-transfer application.

---

## Connect your devices

After the host starts:

1. The host opens PocketBeam in its own browser.
2. The pairing QR is displayed automatically in the pairing card as soon as the host session loads.
3. On another device, scan the QR code with its camera and open the detected link. The QR is generated locally and is unique to the current host session.
4. The connected browser is paired for the current host session. You can now upload, download, preview and share text.

You can also use **Copy link** and send the link privately. The link contains the current session key. Anyone who has it can access the library, so share it only with people you trust.

All devices must be able to reach the host over the same local network. Guest Wi-Fi networks with client isolation may prevent devices from connecting.

## Appearance

PocketBeam follows your device's light or dark appearance the first time it opens. Use the sun/moon control in the top bar to switch immediately, or open **Theme preferences** to choose **Device default**, **Light**, or **Dark**. Your explicit choice is stored in this browser; selecting Device default returns to the operating system setting.

## Appearance

PocketBeam follows your device's light or dark appearance the first time it opens. Use the sun/moon control in the top bar to switch immediately, or open **Theme preferences** to choose **Device default**, **Light**, or **Dark**. Your explicit choice is stored in this browser; selecting Device default returns to the operating system setting.

## Features

- **File transfers:** send multiple files from modern desktop and mobile browsers.
- **Resumable uploads:** files are sent in bounded chunks; interrupted transfers can continue when the same source files are selected again.
- **Folder uploads:** keep relative folder paths on browsers that support directory selection. Unsupported browsers can still send individual files.
- **Transfer queue:** pause, resume, retry or cancel active transfers, with progress, speed and estimated time remaining.
- **Large files:** no application-level size limit is enabled by default. Available storage, filesystem limits and browser capabilities still apply.
- **File library:** search, preview compatible formats, download, and delete files stored on the host.
- **HTTP Range downloads:** supported players can seek within compatible media files.
- **Connected devices:** see PocketBeam browsers that have opened the session recently. This is not a scan of every device on the Wi-Fi network.
- **Shared clipboard:** send text or links to connected browsers. Recipients choose when to copy it.
- **Saved notes:** keep text and links on the host across restarts.
- **QR pairing:** connect another device without typing an IP address or session key.
- **Progressive Web App shell:** the application shell can be cached on supported secure origins. API calls and file content are never cached by the service worker.

## Where your files are stored

PocketBeam keeps the file bytes and metadata on the host device. New installations use a per-user data folder:

| Host platform | Default data folder |
| --- | --- |
| Windows | `%LOCALAPPDATA%\PocketBeam\data` |
| Linux | `$XDG_DATA_HOME/pocketbeam/data`, or `~/.local/share/pocketbeam/data` |
| macOS | `~/Library/Application Support/PocketBeam/data` |
| Android / Termux | `~/storage/shared/PocketBeam/data` when shared storage is available |

**Upgrades preserve existing libraries.** If an older installation already contains files, metadata, notes or unfinished transfers in the repository's `data/` folder, PocketBeam continues using that legacy folder instead of silently switching to an empty library.

To choose another location, set `POCKETBEAM_DATA_DIR` before starting the server. For example:

**Windows PowerShell**

```powershell
$env:POCKETBEAM_DATA_DIR = "D:\PocketBeamData"
.\Start-PocketBeam.bat
```

**Linux / macOS**

```bash
POCKETBEAM_DATA_DIR="$HOME/PocketBeamData" bash start-pocketbeam.sh
```

Do not delete the old `data/` directory until you have confirmed that your files and notes are visible in the new library.

## Privacy and security

PocketBeam is a local-network convenience tool, not an internet-facing file server.

- Files, notes, presence and clipboard data stay on the host. The application does not send them to a PocketBeam cloud service.
- There is no account system, analytics SDK, external AI API, or telemetry.
- Each host session creates a random session key. The pairing link grants access to that session's library.
- Anyone with the link can upload, download, list, and delete shared files and notes. Do not post the link publicly.
- Local transfers use HTTP, not HTTPS. A person able to monitor the same network may be able to observe the link, text, or transferred content.
- Use a trusted private Wi-Fi network or hotspot. **Never port-forward PocketBeam or expose it directly to the public internet.**
- Stop the host when you are finished. Restarting it creates a new session key.

Read [SECURITY.md](SECURITY.md) for the detailed security model and [PRIVACY.md](PRIVACY.md) for data handling.

## Troubleshooting

**The pairing link does not open on another device**
- Your screenshot shows `192.168.137.1`, which is commonly the Windows Internet Connection Sharing / Mobile Hotspot adapter. It is correct only when the Android is connected through that Windows hotspot. In PocketBeam's **Network adapter** selector, choose the adapter that belongs to the network your Android is actually using; the QR and link update together.
- If Android is connected to your normal router Wi-Fi, choose the physical **Wi-Fi** adapter address, not the Windows hotspot / `Local Area Connection*` address. If Android is connected to the Windows hotspot, choose the `Local Area Connection*` adapter instead.
- Confirm both devices are on the same Wi-Fi or hotspot. Guest Wi-Fi, AP isolation, client isolation, or wireless isolation can block device-to-device traffic even when both devices show the same network name.
- On Windows, ensure the server is listening on `0.0.0.0:8787` and allow Node.js through Windows Defender Firewall. If the phone still times out, run the Administrator PowerShell firewall helper above; its rule is limited to `LocalSubnet`.

**The browser says the device is not paired**
- The host may have restarted. Copy the new pairing link or scan its QR code again.
- Open the link in the browser you intend to use. Each browser stores its own pairing session.

**A transfer stops**
- Keep the host running and the source browser open.
- Re-select the same original file to resume its completed chunks.
- Make sure the host has enough free disk space for incoming data and filesystem overhead.

**Folder selection is unavailable**
- Select files individually, or use a current desktop browser with directory-picker support.
- iPhone/iPad browser folder support varies; individual file selection remains available.

**The browser does not open automatically**
- Copy the local URL printed in the host terminal and open it manually.
- Linux desktops need a default browser handler such as `xdg-open`.

## For developers

PocketBeam uses Node.js built-in modules on the server and vanilla browser JavaScript. There are no runtime npm dependencies and no build step.

### Requirements

- Node.js 22 or newer
- Git (optional; needed for cloning and the Android updater)
- A modern browser

### Run from source

```bash
git clone https://github.com/FullStackFailures/PocketBeam.git
cd PocketBeam
npm test
npm start
```

Set `POCKETBEAM_AUTO_OPEN=1` to request that the server opens the host browser after startup.

### Project structure

```text
PocketBeam/
├── server.js
├── public/
│   ├── index.html
│   ├── app.js
│   ├── styles.css
│   ├── sw.js
│   └── vendor/
│       └── qrcode-generator.js
├── scripts/
│   ├── start-windows.ps1
│   ├── allow-windows-firewall.ps1
│   ├── install-android.sh
│   ├── start-android.sh
│   └── update-android.sh
├── test/
└── README.md
```

Run `npm test` before submitting changes. CI tests Node.js 22, 24 and 26 on Windows, Linux and macOS.

## License

PocketBeam is released under the MIT License. See [LICENSE](LICENSE).

The in-app QR generator is vendored under its original MIT license; see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
