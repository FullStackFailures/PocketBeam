# Changelog

## Branding consistency — 2026-12-14

- Unified the website header, browser favicon, PWA icon and README artwork on the same `public/icon.svg` asset.
- Standardized the mark to a warm cream tile, orange beam dot and dark arrow; the mark no longer reverses colors with the selected website theme.
- Versioned the service-worker cache so previously cached branding is refreshed.


## 3.2.2 — 2026-12-14

- Removed the unreliable browser folder picker. Some Android browser/file-picker combinations returned a zero-byte directory placeholder instead of the files inside it; multi-file selection and drag-and-drop remain available.
- Changed default storage to `./data` relative to the launch working directory. Official Windows, Linux/macOS and Termux launchers start from the extracted project folder.
- Added a non-destructive migration: when the new local data folder is empty, an existing platform-specific library is copied into it and the old source is retained as a backup.


## 3.2.1 — 2026-12-14

- Fixed transfer-card horizontal overflow: queue rows and their children now respect the available workspace width, truncate long names and wrap metadata instead of pushing into the Devices panel.
- Fixed lost Pause/Cancel clicks during active uploads. Progress events update the existing row in place and do not recreate controls during pointer interaction.
- Made Pause deterministic: it stops scheduling new chunks, aborts in-flight chunk requests, and waits for request cleanup before entering Paused. Resume retries interrupted chunks without consuming the transient-network retry budget. Cancel wakes paused workers, aborts active requests, waits for task cleanup and removes the host-side transfer once.
- Hardened Windows manifest persistence by serializing concurrent writes to each JSON path, syncing temporary files before replacement, and retrying transient EPERM/EACCES/EBUSY rename failures with bounded backoff.
- Added regression coverage for transient Windows rename failures, concurrent chunk writes, stable transfer controls and pause/cancel state handling.

## 3.2.0 — 2026-12-14

- Fixed a chunk visibility race: uploads now write to unique temporary files and atomically publish a chunk only after the expected byte count is verified. Transfer scans no longer delete in-flight chunks.
- Made file assembly resumable through durable 16-chunk checkpoints. Source chunks are reclaimed only after a batch is synced and its checkpoint is committed; an interrupted batch can be retried without re-uploading the verified prefix. Repeated completion requests return the existing library file instead of duplicating it.
- Reworked pause/resume to abort active chunk requests safely and retry the same chunk after resume without consuming the network retry budget.
- Added a fresh host-side transfer-list refresh before matching a reselected source file, including transfers whose chunks are all present but still need finalization, plus automatic re-check and retry when the host reports missing chunks.
- Added an owner role for localhost-origin presence and stable Connected device 1, 2, … labels for other browsers.
- Exposed a unique session ID per server process, preserved fresh session-key rotation, and made connected browsers return to the pairing gate when a restarted host rejects their old key.
- Added QR scanning to the pairing gate, with live camera support where the browser allows it, a QR-photo fallback on supported browsers, and automatic navigation to the host origin encoded in a newly scanned pairing QR.
- Updated camera permissions, README instructions, UI contracts and regression tests.

## 3.1.0 — 2026-12-14

- Rebuilt the interface around a single-page workspace: a slim top bar with section links, an inline library summary, and a two-column layout with transfer and library on the left and devices and text on the right. The previous sidebar, fake workspace switcher and stat tiles are gone.
- New visual identity: warm paper and ink palette with one orange accent, Bricolage Grotesque headings, Geist body text and Geist Mono for technical detail. All text and control colors meet WCAG AA contrast in both light and dark themes.
- Fonts are bundled in `public/fonts/` (SIL OFL 1.1) so nothing is requested from the internet; the service worker caches them for offline use.
- Added a beam line under the top bar that animates while uploads are running, and a clearer drag-over state on the drop area.
- Devices are shown as a connected list with this browser highlighted. The pairing QR and link live under Add a device and start collapsed on phones, where the device is usually the one scanning.
- Fixed pairing link and Copy button being clipped in the side column, horizontal overflow on very narrow screens (320 px), and file rows repeating the filename in their subtitle.
- Transfer, resumable upload, QR pairing, LAN adapter selection and theme behavior are unchanged. UI regression tests now also check that fonts are local.

## 3.0.5 — 2026-12-14

- Redesigned the transfer workspace with a clearer hierarchy, consistent surfaces, stronger typography, and refined navigation and controls.
- Added a system-aware light/dark theme, a one-click theme switch, and Device default / Light / Dark appearance preferences persisted per browser.
- Updated the PWA manifest fallback colors, service-worker cache, and UI regression checks. Transfer, QR pairing, LAN adapter selection, and upload behavior remain unchanged.

## 3.0.4 — 2026-12-14

- Updated Windows firewall recovery to work on Private, Public and Domain profiles while limiting inbound traffic to LocalSubnet only.
- Documented the Windows Mobile Hotspot / Internet Connection Sharing address `192.168.137.1` and how to select the adapter matching the Android device's actual network.
- Added regression coverage for the firewall rule's LocalSubnet scope and refreshed the application / service-worker version.

## 3.0.3 — 2026-12-14

- Prioritised Wi-Fi and physical Ethernet adapters when selecting the default LAN pairing address; ignored loopback, link-local and multicast addresses.
- Added an in-app network-adapter selector that regenerates the pairing link and QR for the selected interface.
- Printed alternate LAN pairing URLs at startup and added a Windows Private-network firewall recovery helper.
- Added regression tests for adapter filtering, selection and LAN binding; refreshed the service-worker cache.

## 3.0.2 — 2026-12-13

- Rebuilt the browser workspace around a persistent desktop navigation rail and a mobile section dock.
- Reordered the core workflow: send files, track transfers, browse the library, pair nearby devices, and share text.
- Added keyboard-accessible upload activation, section-aware navigation, and a useful file-library empty state.
- Reworked responsive layouts, file rows, transfer progress, device presence, pairing instructions, and text sharing.
- Updated the service-worker cache and product version for the redesigned app.


## 3.0.1 — 2026-12-13

- Reworked the interface with a clearer file-transfer layout, calmer light theme, stronger text contrast, and fewer decorative card treatments.
- Simplified pairing, upload, library, device and clipboard copy; clarified the local-network HTTP security warning.
- Tightened browser folder-picker fallback messages and the empty clipboard state.
- Bumped the service-worker cache so installed PWAs receive the refreshed UI.

## 3.0.0 — 2026-12-13

- Repositioned PocketBeam as a host-and-browser-client product for Windows, Linux, macOS, Android, iPhone and iPad.
- Added a one-click Windows launcher that downloads a user-local Node.js LTS runtime when Node.js 22+ is not installed.
- Added a Linux/macOS launcher with a user-local Node.js LTS runtime bootstrap and automatic browser opening.
- Added guided Termux install, start and update scripts for Android.
- Added platform-specific per-user data directories while preserving existing v1/v2 libraries in the repository's `data/` directory.
- Added local in-app QR pairing using a vendored MIT-licensed QR generator; no external QR service is used.
- Reworked onboarding, host/client wording, iPhone/iPad Safari guidance, Windows firewall instructions, and cross-platform troubleshooting.
- Expanded CI to test Node.js 22, 24 and 26 on Windows, Linux and macOS.
- Kept the server's built-in Node.js architecture and zero runtime npm dependencies.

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
