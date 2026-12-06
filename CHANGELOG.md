# Changelog

## 2.1.0 — 2026-12-05

- Removed the default 1 GiB per-file application cap. File size is now limited by available storage and filesystem/runtime constraints; an optional `MAX_FILE_MB` cap remains available.
- Updated the session API and UI to display unlimited-by-app-default behavior accurately.
- Hardened folder selection: distinct file and directory picker flows, support for `showDirectoryPicker()` where available, and a clear fallback when a browser silently returns a flat file list.
- Added directory-handle traversal so supported pickers preserve nested folder paths.
- Bumped the PWA cache version to prevent stale v2.0 frontend code from being reused.

## 2.0.0 — 2026-12-05

- Added 4 MiB resumable chunk uploads with bounded parallelism, per-transfer pause/resume/cancel/retry, progress, throughput and ETA.
- Added folder selection and relative-path preservation.
- Added active browser presence, Server-Sent Events and live connected-device updates.
- Added shared live clipboard text with explicit copy and save-to-notes actions.
- Added 24-hour cleanup for incomplete transfer sessions.
- Reworked the interface into a restrained, mobile-first AMOLED utility layout with accessible SVG controls and reduced-motion support.
- Preserved v1 file and note storage compatibility.

## 1.0.0 — 2026-12-05

- First release of the Termux-hosted local file and clipboard bridge.
- Added one-time session pairing, file streaming, byte-range downloads, notes, previews and deletion.
- Added responsive mobile UI, PWA shell, security headers and Node built-in test suite.
