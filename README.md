# PocketBeam 2.1

**A local-first, resumable file transfer and shared clipboard hub hosted by your Android phone.**

PocketBeam turns your phone into a temporary file server for devices you intentionally connect on the same Wi-Fi or hotspot. The phone stores the files; other devices use a browser. No account, cloud storage, paid API or always-on external server is involved.

## v2.1 highlights

- No default per-file cap; practical limits are available storage, filesystem and browser capability. Set `MAX_FILE_MB` to impose an optional limit.
- Separate file and folder pickers. Uses the browser directory-handle picker where available, otherwise `webkitdirectory`. Refuses to silently flatten a folder selection when relative paths are unavailable.
- Lower peak assembly overhead: flushed chunks are removed in batches during final assembly.
- Resumable 4 MiB chunked uploads, pause/resume/cancel/retry, multiple concurrent transfers, folder uploads with relative paths, live session updates, connected browsers and shared clipboard.
- Built with Node.js built-ins; no runtime npm dependencies.

## Run on Android (Termux)

1. Install Termux from a trusted source and grant storage access:
   `termux-setup-storage`
2. Install Node.js and unzip:
   `pkg update && pkg install nodejs-lts unzip`
3. Extract the project into your preferred folder.
4. Start PocketBeam:
   `bash start.sh`
5. Open the LAN URL printed by the server on another device connected to the same Wi-Fi or phone hotspot.

To set an optional 20 GiB per-file cap:
`MAX_FILE_MB=20480 bash start.sh`

## Project structure

- `server.js` — HTTP server, upload/session APIs, SSE and static asset serving
- `public/` — browser UI, styles, app logic, PWA manifest and service worker
- `test/server.test.js` — automated server tests
- `scripts/setup-termux.sh` and `start.sh` — Termux setup and launch helpers
- `docs/superpowers/` — v2 design and implementation notes

## Security and privacy

PocketBeam is intended for trusted devices on a private LAN/hotspot. It is not an internet-facing file host. Anyone who can reach the server on the local network may be able to interact with the session; use a trusted network and stop the server when finished. See `SECURITY.md` and `PRIVACY.md`.

## License

MIT. See `LICENSE`.
