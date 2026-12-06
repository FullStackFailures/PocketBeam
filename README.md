<div align="center">
  <img src="public/icon.svg" alt="PocketBeam icon" width="104" height="104" />
  <h1>PocketBeam</h1>
  <p><strong>Move files between your devices. Keep them on your phone.</strong></p>
  <p>A local-first, resumable file-transfer and shared-clipboard hub that turns an Android phone into your personal file-sharing server.</p>
  <p>
    <a href="https://github.com/FullStackFailures/PocketBeam"><img src="https://img.shields.io/github/stars/FullStackFailures/PocketBeam?style=flat" alt="GitHub stars" /></a>
    <a href="https://github.com/FullStackFailures/PocketBeam/network/members"><img src="https://img.shields.io/github/forks/FullStackFailures/PocketBeam?style=flat" alt="GitHub forks" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT license" /></a>
    <img src="https://img.shields.io/badge/Node.js-18%2B-43853D?logo=node.js&logoColor=white" alt="Node.js 18 or newer" />
    <img src="https://img.shields.io/badge/Android-Termux-3DDC84?logo=android&logoColor=white" alt="Android with Termux" />
    <img src="https://img.shields.io/badge/runtime%20dependencies-none-brightgreen" alt="No runtime dependencies" />
  </p>
</div>

---

## What is PocketBeam?

PocketBeam lets you transfer files between devices using nothing more than an Android phone, a browser, and a shared Wi-Fi network or phone hotspot.

Run PocketBeam on your Android phone. Open the pairing link on a laptop, tablet, or another phone. You can then send files and folders, resume interrupted uploads, download stored files, and share text between paired browsers.

Your Android phone acts as the host, and transferred files are stored on that phone. You do not need to create an account, install a desktop client, subscribe to a cloud service, or upload your files to an external server.

PocketBeam is built with Node.js core modules and a browser interface. It has **zero runtime npm dependencies**.

> **Current version: 2.1.0** · Android / Termux host · Browser clients · Local-network transfers

## Features

| Capability | What you get |
| --- | --- |
| **Resumable transfers** | Files are uploaded in 4 MiB chunks. An interrupted upload can continue when you select the same source file again. |
| **Transfer controls** | Pause, resume, retry, or cancel transfers. Track progress, transfer speed, and estimated time remaining. |
| **Folder uploads** | Select a directory and preserve its relative folder structure when your browser supports it. |
| **Multiple transfers** | Upload up to two files concurrently, with bounded chunk-request concurrency per file. |
| **Connected devices** | See browsers that have paired with your PocketBeam session and are actively sending presence heartbeats. |
| **Shared clipboard** | Send text to paired browsers in real time. Each recipient chooses when to copy it to their system clipboard. |
| **File library** | Browse stored files, preview supported content, download files, and remove items. |
| **Saved notes** | Save text and links in a notes area that persists across server restarts. |
| **Large-file support** | No application-imposed file-size cap by default. Real limits depend on available storage, the filesystem, and browser capabilities. |
| **Media seeking** | HTTP byte-range downloads allow compatible media players to seek within audio and video files. |
| **Mobile-friendly interface** | Use a responsive, AMOLED-oriented interface with accessible controls and a Progressive Web App shell. |

## What you need

- An Android phone to run the PocketBeam server.
- [Termux](https://termux.dev/) installed on that phone.
- Node.js 18 or newer.
- A second device with a modern web browser.
- A trusted Wi-Fi network or phone hotspot shared by the devices.

No root access, separate desktop application, database server, or paid API is required.

## Install and run on Android

There are two ways to get PocketBeam onto your phone. **Cloning the repository from Termux is the simplest option.**

### Option A — Install using Git (recommended)

1. Install Termux from a trusted distribution source and open it.
2. Update packages and install Node.js and Git:

```bash
pkg update -y
pkg install -y nodejs-lts git
```

3. Clone PocketBeam and start it:

```bash
git clone https://github.com/FullStackFailures/PocketBeam.git
cd PocketBeam
bash start.sh
```

### Option B — Install from the ZIP archive

1. Open the repository on GitHub.
2. Select **Code → Download ZIP** and save the archive to your Android phone.
3. Extract the archive using your preferred file manager.
4. In Termux, enable shared-storage access if you extracted the project into Android shared storage:

```bash
termux-setup-storage
pkg install -y nodejs-lts unzip
```

5. Move into the extracted `PocketBeam` directory and start the server. For example, if you extracted it directly into the root of internal shared storage:

```bash
cd "/storage/emulated/0/PocketBeam"
bash start.sh
```

The example path is only a default example. Use the actual folder where you extracted the project. You can also keep the project inside Termux's home directory.

### Connect your devices

1. Connect your Android phone and the receiving device to the same trusted Wi-Fi network or phone hotspot.
2. Keep PocketBeam running in Termux.
3. Open the pairing URL printed in the Termux terminal on the receiving device. You can also scan the terminal QR code when optional QR support is installed.
4. The PocketBeam interface opens in the receiving device's browser. Select files or a folder and start transferring.
5. Use the file library to view or download items stored on the host phone.

Use the phone-local URL printed in Termux to open PocketBeam on the host phone itself. The Termux process must remain active during transfers. Press `Ctrl+C` in Termux to stop the server.

## Configuration

PocketBeam can be configured with environment variables:

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `8787` | HTTP port used by the server. |
| `MAX_FILE_MB` | `0` (no application cap) | Optional positive per-file limit in MiB. When unset or set to `0`, the application-level cap is disabled. |
| `POCKETBEAM_DATA_DIR` | `./data` | Directory used for stored files, metadata, notes, and incomplete transfers. |

For example, to use port 8788 and set a 20 GiB per-file limit:

```bash
PORT=8788 MAX_FILE_MB=20480 bash start.sh
```

Disabling the application-level limit does **not** mean storage is unlimited. Available phone storage, filesystem constraints, browser limitations, and JavaScript's safe integer range remain practical limits. Keep additional free space available for incoming chunks and filesystem overhead.

## Folder upload compatibility

Folder selection depends on your browser. PocketBeam uses `showDirectoryPicker()` where supported and falls back to the `webkitdirectory` input where available.

Some mobile browsers may open a regular file picker instead of a folder picker. If a browser returns a flat file list without relative directory paths, PocketBeam rejects that selection rather than silently flattening your folder structure.

For the best experience, use an up-to-date browser with directory-selection support. Individual file uploads work independently of folder-picker support.

## How it works

```mermaid
flowchart LR
    A[Your Android phone running Termux] --> B[PocketBeam Node.js server]
    B --> C[(Files stored on your phone)]
    D[Your phone browser] <-->|Pairing key / HTTP| B
    E[Your laptop, tablet or other phone] <-->|Pairing link / HTTP| B
    E <-->|Chunked uploads / Range downloads| C
    D <-->|Live events / shared text| B
```

- PocketBeam generates a new random session key each time the server starts.
- API requests that access the session must include the session key.
- Uploads are staged as 4 MiB chunks on disk and assembled into stored files.
- Incomplete transfer sessions expire after 24 hours.
- Paired browsers send periodic heartbeats. Device presence expires after 45 seconds without a heartbeat.
- Shared clipboard content and active device presence are held in memory and reset when the server restarts.

## Where your files are stored

PocketBeam stores persistent content locally in its configured data directory. By default, this is the `data/` folder inside the PocketBeam project:

```text
data/
├── files/       # Stored file bytes, named with generated IDs
├── metadata/    # Original names, relative paths, MIME types, hashes and timestamps
├── notes/       # Saved text and links
└── transfers/   # Incomplete chunk uploads and manifests
```

Completed files and saved notes remain available after the server restarts. Incomplete transfers expire after 24 hours. Your pairing key changes every time the server starts, so old pairing links stop working.

The shared clipboard is temporary and is cleared when the server restarts. PocketBeam does not silently read your device's operating-system clipboard. You choose what text to share, and recipients tap **Copy** when they want to copy it.

To remove all PocketBeam content, stop the server and delete the configured data directory. Do not delete `data/` when upgrading if you want to keep your stored files and notes.

## Security and privacy

PocketBeam is intended for use on a **trusted private local network**. It is a convenient personal transfer tool, not a hardened public file-sharing service.

- PocketBeam uses HTTP, not HTTPS. Pairing keys, file contents, and clipboard text are not encrypted while travelling over the local network.
- Anyone who can reach the server and obtain a valid pairing link or key may be able to interact with the session, including uploading, downloading, viewing notes, and deleting content.
- Avoid public Wi-Fi, untrusted guest networks, and networks with unknown users.
- Do not expose PocketBeam to the public internet using router port forwarding, a public tunnel, or a reverse proxy.
- Your browser's operating-system clipboard is not read silently. You submit text to share, and each recipient explicitly chooses to copy it.
- PocketBeam does not make outbound analytics, advertising, AI-service, or cloud-storage requests.

Read [SECURITY.md](SECURITY.md) for the security model and [PRIVACY.md](PRIVACY.md) for details about data handling. Avoid using PocketBeam for highly sensitive transfers.

## Run tests or contribute

To run PocketBeam's automated tests or work on the source code, use Node.js 18 or newer:

```bash
git clone https://github.com/FullStackFailures/PocketBeam.git
cd PocketBeam
node --test
```

You can also run the test script:

```bash
npm test
```

There is no `npm install` step because PocketBeam uses only Node.js built-in modules. To start the server from the project directory:

```bash
npm start
```

The test suite covers request authentication, safe filename and path handling, uploads, byte-range downloads, notes, transfer resume and cancellation, expiry, live presence, Server-Sent Events, clipboard behavior, upload limits, folder-picker behavior, and multi-batch assembly.

Bug reports, reproducible issues, and focused improvements are welcome. Run `node --test` before submitting a pull request and include relevant documentation updates. See [CONTRIBUTING.md](CONTRIBUTING.md) for contribution guidelines.

For security-sensitive reports, use GitHub's private vulnerability reporting where available. Do not publish exploit details in a public issue.

## Project structure

```text
PocketBeam/
├── server.js                       # HTTP server, session APIs, uploads, SSE and downloads
├── package.json                    # Node.js metadata and scripts
├── start.sh                        # Termux launcher
├── scripts/setup-termux.sh         # Termux setup helper
├── public/
│   ├── index.html                  # Browser app shell
│   ├── app.js                      # Frontend behavior and transfers
│   ├── styles.css                  # Responsive UI styles
│   ├── sw.js                       # Service worker
│   ├── manifest.webmanifest        # PWA manifest
│   └── icon.svg                    # App icon
├── test/server.test.js             # Automated test suite
├── docs/superpowers/               # Design and implementation notes
├── data/                           # Runtime files and metadata (created locally)
├── SECURITY.md                     # Security model and safe-use guidance
├── PRIVACY.md                      # Data handling and privacy notes
├── CHANGELOG.md                    # Version history
└── LICENSE                         # MIT license
```

## Version history

See [CHANGELOG.md](CHANGELOG.md) for the complete release history.

- **2.1.0** — removed the default 1 GiB application cap, improved folder-selection fallback behavior, and reduced temporary storage overhead during final assembly.
- **2.0.0** — introduced resumable chunked uploads, folder uploads, transfer controls, connected-device presence, live shared clipboard, and a refreshed interface.
- **1.0.0** — initial local file and clipboard bridge with session pairing, streaming downloads, notes, previews, and file deletion.

## Troubleshooting

<details>
  <summary><strong>Another device cannot open the pairing link</strong></summary>

  Confirm both devices are on the same Wi-Fi network or hotspot. Guest-network or client isolation, VPNs, and firewall settings can block local connections. Keep Termux running and check whether your phone's IP address has changed.
</details>

<details>
  <summary><strong>PocketBeam says the device is not paired</strong></summary>

  Open the complete pairing URL, including the part after `#`, or enter the session key printed in Termux. Restarting the server invalidates previous session keys and pairing links.
</details>

<details>
  <summary><strong>A transfer stops or fails</strong></summary>

  Use **Retry** in the transfer row. After a browser reload, select the same source file again to resume a matching incomplete transfer. Check that your phone has enough free storage.
</details>

<details>
  <summary><strong>A connected device disappears</strong></summary>

  Device presence is based on active browser heartbeats, not router-level device discovery. A closed or suspended browser expires from the list after 45 seconds and should reappear when it reconnects.
</details>

<details>
  <summary><strong>The folder picker does not preserve folders</strong></summary>

  Folder support depends on the browser. PocketBeam rejects a flat selection when relative paths are unavailable so your folder structure is not silently lost. Try a browser with directory-picker support, or transfer individual files.
</details>

<details>
  <summary><strong>The clipboard does not copy automatically</strong></summary>

  This is intentional. Paste text into PocketBeam and choose **Share with devices**. On the receiving device, tap **Copy** to place the text on that device's system clipboard.
</details>

<details>
  <summary><strong>Port 8787 is already in use</strong></summary>

  Start PocketBeam with another port, for example `PORT=8788 bash start.sh`, and open the new URL printed in Termux.
</details>

<details>
  <summary><strong>No QR code appears in Termux</strong></summary>

  The pairing URL still works. QR output is optional and requires `qrencode`. Install it with `pkg install qrencode`.
</details>

## License and acknowledgements

PocketBeam is released under the [MIT License](LICENSE).

The design research considered projects such as [PairDrop](https://github.com/schlagmichdoch/PairDrop), [LocalSend](https://github.com/localsend/localsend), [Snapdrop](https://github.com/SnapDrop/snapdrop), and [Lanvan](https://github.com/P7XCKD/lanvan). PocketBeam's implementation and interface are original; no source files from those projects are included, and their licenses do not apply to this repository.

---

<div align="center">
  <sub>Transfer what you need. Keep control of where your files go.</sub>
</div>
