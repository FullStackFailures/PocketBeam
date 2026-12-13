# Privacy

PocketBeam is designed for file transfers on a trusted local network.

## Data handling

- File bytes, file metadata and saved notes stay on the host device in its configured PocketBeam data directory.
- New installations use a per-user data directory appropriate to the host operating system. Existing v1/v2 libraries in the repository's `data/` directory are retained when PocketBeam detects stored files, metadata, notes or unfinished transfers there.
- Incomplete transfer chunks are stored under `transfers/` and expire after 24 hours.
- Connected-device presence and the latest shared clipboard item are held in server memory only. They are cleared when the server restarts; presence also expires after 45 seconds without a heartbeat.
- The browser stores the current session key and a local device label/ID in local storage.
- The pairing link contains the session key. Anyone who receives that link can access the active PocketBeam library.

## Network activity

- During normal operation, the browser communicates with the PocketBeam host over the local network.
- PocketBeam does not send file contents, metadata, notes, clipboard text, device names, or usage analytics to a PocketBeam cloud service.
- The application does not use analytics, advertising, AI, or third-party storage services.
- The Windows and Linux/macOS launchers may download the official Node.js LTS runtime on first use when a compatible Node.js installation is not present. The Android installer uses Termux package repositories and downloads the PocketBeam source from GitHub. These are setup downloads, not file-transfer relays.
- The local QR code is generated on the device using a vendored JavaScript library. No remote QR image service receives the pairing link.

## Clipboard behavior

- The browser does not silently read the system clipboard.
- Text is shared only after the user submits it in PocketBeam.
- A connected user copies received text to the operating-system clipboard only after selecting Copy.

## Important limitations

- HTTP is not encrypted. A person who can observe the local network may be able to capture the pairing key, clipboard text or file contents.
- PocketBeam is intended for a trusted private Wi-Fi network or hotspot, not public Wi-Fi or direct internet exposure.
- iPhone and iPad connect through Safari as browser clients; they do not host the Node.js server.

Stop the host when you are finished and do not port-forward it to the public internet.
