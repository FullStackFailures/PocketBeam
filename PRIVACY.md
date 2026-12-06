# Privacy

PocketBeam is designed for transfers on a private local network.

- File bytes, file metadata and saved notes are stored under the local `data/` directory on the phone hosting PocketBeam.
- Incomplete transfer chunks are stored under `data/transfers/` and expire after 24 hours.
- Connected-device presence and the latest shared clipboard item are held in server memory only. They are cleared when the server restarts; presence also expires after 45 seconds without a heartbeat.
- The browser stores the current session key and a local device label/ID in local storage.
- PocketBeam does not contact analytics, advertising, AI, storage or other third-party services.
- The browser does not silently read the system clipboard. Text is shared only after the user submits it, and copied to the OS clipboard only after the user taps Copy.
- HTTP is not encrypted. Use a trusted private Wi-Fi network and do not expose the server to the public internet.
