<div align="center">
  <img src="public/icon.svg" alt="PocketBeam icon" width="104" height="104" />
  <h1>PocketBeam</h1>
  <p><strong>Move files between your devices. Keep them on your phone.</strong></p>
  <p>A local-first, resumable file-transfer and shared-clipboard hub hosted by an Android phone with Termux.</p>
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

PocketBeam turns an Android phone into a small, temporary file server for devices on the same trusted Wi-Fi network or phone hotspot. Open the pairing link on another device and transfer files through its browser—no companion app, account, cloud drive, external server, or paid API required.

The phone is the host and remains the place where transferred files are stored. PocketBeam is built with Node.js core modules and a browser-based interface, so the project has **zero runtime npm dependencies**.

> **Current release: 2.1.0** · Android / Termux host · Browser clients · Private LAN use

## Highlights

| Capability | What it does |
| --- | --- |
| **Resumable transfers** | Uploads are split into 4 MiB chunks. Interrupted transfers can continue by selecting the same source file again. |
| **Transfer controls** | Pause, resume, retry, or cancel transfers; view progress, throughput, and estimated time remaining. |
| **Folder uploads** | Select a directory and preserve relative paths when the browser exposes directory information. |
| **Multiple transfers** | Process up to two files concurrently, with bounded chunk-request concurrency per file. |
| **Live device presence** | See browsers that have paired with this PocketBeam session and are actively sending presence heartbeats. |
| **Shared clipboard** | Send text to paired browsers in real time. Recipients choose when to copy it to their system clipboard. |
| **File library** | Preview supported content, download files, and remove stored items. |
| **Saved notes** | Keep text and links in a persistent notes area. |
| **Large-file handling** | No application-imposed file-size cap by default; actual limits depend on free storage, filesystem, and browser constraints. |
| **Range downloads** | HTTP byte-range support allows compatible media players to seek within audio and video files. |
| **Phone-first interface** | Responsive AMOLED-oriented UI, PWA shell, accessible controls, and consistent SVG icons. |

## Why PocketBeam?

- **Local by design:** file bytes and saved notes stay in the host phone's `data/` directory.
- **No cloud dependency:** no analytics, advertising, AI service, account system, or external storage provider.
- **Lightweight server:** Node.js built-ins only; no `npm install` is required.
- **Bounded memory use:** upload chunks stream to disk instead of buffering an entire large file in server memory.
- **Safer file handling:** generated storage IDs, normalized relative paths, session-key-protected APIs, security headers, and restricted inline content types.
- **Portable clients:** paired devices use a modern web browser; there is no separate desktop client to install.

## Quick start on Android

PocketBeam is designed to run from **Termux** on the Android phone that will host the files.

### 1. Install the requirements

Install Termux from a trusted distribution source, open it, and run:

```bash
termux-setup-storage
pkg update -y
pkg install -y nodejs-lts unzip
```

Node.js 18 or newer is required. The project does not need a separate package-install step.

### 2. Put the project on your phone

For the Galaxy Experience folder used in this setup, extract the project into:

```text
Internal storage/Galaxy Experience/PocketBeam
```

From Termux, that path is:

```bash
/storage/emulated/0/Galaxy Experience/PocketBeam
```

### 3. Start the server

```bash
cd "/storage/emulated/0/Galaxy Experience/PocketBeam"
bash start.sh
```

PocketBeam creates its local data folders and starts the server on port `8787` by default. The terminal prints the phone-local URL, a LAN pairing URL containing the session key, and the session key for manual pairing. If `qrencode` is installed, it also prints a terminal QR code.

### 4. Pair another device

1. Connect the phone and receiving device to the same trusted Wi-Fi network or phone hotspot.
2. Keep PocketBeam running in Termux.
3. Open the pairing URL on the other device, or scan the terminal QR code.
4. Select files or a folder in the browser and manage the transfer from the transfer panel.

Use the phone-local URL on the host phone. The Termux process must remain active while transfers are in progress. Press `Ctrl+C` to stop the server.

## Configuration

PocketBeam reads configuration from environment variables:

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `8787` | HTTP port used by the server. |
| `MAX_FILE_MB` | `0` (no app cap) | Optional positive per-file limit in MiB. `0`, unset, or invalid values leave the application-level cap disabled. |
| `POCKETBEAM_DATA_DIR` | `./data` | Directory used for stored files, metadata, notes, and incomplete transfers. |

Example: change the port and apply a 20 GiB per-file cap:

```bash
PORT=8788 MAX_FILE_MB=20480 bash start.sh
```

The default does **not** mean infinite storage. Available phone storage, filesystem constraints, browser limitations, and JavaScript's safe integer range remain practical limits. Leave extra free space for incoming chunks and filesystem overhead.

## Folder upload compatibility

Folder selection is browser-dependent. PocketBeam uses `showDirectoryPicker()` where supported and falls back to the `webkitdirectory` input where available. If a browser returns a flat file selection without relative directory paths, PocketBeam rejects that selection rather than silently flattening the folder structure.

Some mobile browsers may open a regular file picker for the folder action. Use an up-to-date browser and check that it supports directory selection before relying on folder uploads. Individual file uploads remain available independently of folder-picker support.

## How it works

```mermaid
flowchart LR
    A[Android phone running Termux] --> B[PocketBeam Node.js server]
    B --> C[(Local data directory)]
    D[Phone browser] <-->|Pairing key / HTTP| B
    E[Other device browser] <-->|Pairing link / HTTP| B
    E <-->|Chunked uploads / Range downloads| C
    D <-->|Live events / shared text| B
```

- The server generates a new random session key each time it starts.
- Protected API requests must include that session key.
- Uploads are staged as 4 MiB chunks on disk and assembled into stored files.
- Incomplete transfer sessions expire after 24 hours.
- Paired browsers send heartbeats; presence expires after 45 seconds without one.
- Shared clipboard content and active presence are held in memory and reset when the server restarts.

## Data and persistence

All persistent user content is stored locally under the configured data directory:

```text
data/
├── files/       # Stored file bytes, named by generated UUIDs
├── metadata/    # Original names, relative paths, MIME types, hashes and timestamps
├── notes/       # Saved text and links
└── transfers/   # Incomplete chunk uploads and manifests (24-hour expiry)
```

Files and saved notes survive server restarts. Incomplete transfers expire after 24 hours. The pairing key changes on every start, so previous pairing links stop working. The shared clipboard is not persistent and is cleared when the server restarts.

To remove all PocketBeam content, stop the server and delete the configured data directory. Do not delete `data/` when upgrading if you want to preserve stored files and notes.

## Security and privacy

PocketBeam is a convenience tool for a **trusted private LAN**, not a hardened public file-sharing service.

- The server uses HTTP, not HTTPS. Pairing keys, file contents, and clipboard text are not encrypted in transit.
- Anyone who can access a valid pairing link/key can interact with the session, including uploading, downloading, viewing notes, and deleting content.
- Do not use PocketBeam on public Wi-Fi, guest networks you do not trust, or networks with unknown users.
- Do not port-forward the server or expose it through a public tunnel or reverse proxy.
- The browser does not silently read the operating-system clipboard. Text is shared only after the user submits it, and copying happens only after a recipient taps Copy.
- PocketBeam does not make outbound analytics, advertising, AI, or cloud-storage requests.

Read [SECURITY.md](SECURITY.md) for the security model and [PRIVACY.md](PRIVACY.md) for the data-handling summary. Please do not use PocketBeam for highly sensitive transfers.

## Development

Requirements: Node.js 18 or newer.

```bash
git clone https://github.com/FullStackFailures/PocketBeam.git
cd PocketBeam
node --test
```

Or run the package script:

```bash
npm test
```

There is no `npm install` step because PocketBeam uses only Node.js built-in modules. Start the app locally with:

```bash
npm start
```

The test suite covers request authentication, safe filename and path handling, uploads, byte-range downloads, notes, transfer resume/cancellation, expiry, live presence, Server-Sent Events, clipboard behavior, upload limits, directory-picker behavior, and multi-batch assembly.

## Project layout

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
├── test/server.test.js             # Node test-runner suite
├── docs/superpowers/               # v2 design and implementation notes
├── data/                           # Runtime data (not committed)
├── SECURITY.md                     # Security model and safe-use guidance
├── PRIVACY.md                      # Data handling and privacy notes
├── CHANGELOG.md                    # Version history
└── LICENSE                         # MIT license
```

## Releases and version history

See [CHANGELOG.md](CHANGELOG.md) for the detailed release history.

- **2.1.0** — removed the default 1 GiB application cap, improved folder-selection fallback behavior, and reduced peak final-assembly storage overhead.
- **2.0.0** — added resumable chunked uploads, folder uploads, transfer controls, active-device presence, live shared clipboard, and a refreshed interface.
- **1.0.0** — initial local file and clipboard bridge with session pairing, streaming downloads, notes, previews, and deletion.

## Troubleshooting

<details>
  <summary><strong>The pairing link does not open on another device</strong></summary>

  Confirm both devices are on the same Wi-Fi/hotspot, disable guest-network/client isolation, temporarily turn off VPNs, and verify that the phone's IP address has not changed. Keep Termux running.
</details>

<details>
  <summary><strong>The page says the device is not paired</strong></summary>

  Open the complete pairing URL, including the part after `#`, or enter the session key printed in Termux. Restarting the server invalidates previous keys and pairing links.
</details>

<details>
  <summary><strong>A transfer stops or fails</strong></summary>

  Use Retry in the transfer row. After a browser reload, select the same source file again to resume a matching incomplete transfer. Confirm that the phone has sufficient free storage.
</details>

<details>
  <summary><strong>A paired device disappears</strong></summary>

  Presence is based on active browser heartbeats, not router-level device discovery. A closed or suspended browser expires from the list after 45 seconds and should reappear when it reconnects.
</details>

<details>
  <summary><strong>The folder picker selects files without folders</strong></summary>

  Folder support depends on the browser. PocketBeam rejects a flat selection when relative paths are unavailable so the folder structure is not silently lost. Try a browser with directory-picker support, or send individual files.
</details>

<details>
  <summary><strong>The clipboard did not copy automatically</strong></summary>

  That is intentional. Paste text into PocketBeam and choose Share with devices. The receiving device must tap Copy to place the text in its system clipboard.
</details>

<details>
  <summary><strong>Port 8787 is already in use</strong></summary>

  Start PocketBeam with another port, for example `PORT=8788 bash start.sh`, and use the new URL printed in Termux.
</details>

<details>
  <summary><strong>No QR code appears in Termux</strong></summary>

  The pairing URL still works. QR output is optional and requires `qrencode` (`pkg install qrencode`).
</details>

## Contributing

Bug reports, reproducible issues, and focused improvements are welcome. Before opening a pull request, run `node --test` and include any relevant documentation updates. See [CONTRIBUTING.md](CONTRIBUTING.md) for the project conventions.

For security-sensitive reports, use GitHub's private vulnerability reporting where it is enabled; do not publish exploit details in a public issue.

## License and acknowledgements

PocketBeam is released under the [MIT License](LICENSE).

The design research considered projects such as [PairDrop](https://github.com/schlagmichdoch/PairDrop), [LocalSend](https://github.com/localsend/localsend), [Snapdrop](https://github.com/SnapDrop/snapdrop), and [Lanvan](https://github.com/P7XCKD/lanvan). PocketBeam's implementation and interface are original; no source files from those projects are included, and their licenses do not apply to this repository.

---

<div align="center">
  <sub>Built for quick, private transfers between devices on your own network.</sub>
</div>
