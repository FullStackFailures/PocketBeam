# Changelog

## 3.0.5 — 2026-12-14

- Redesigned the transfer workspace with a clearer hierarchy, consistent surfaces, stronger typography, and refined navigation and controls.
- Added a system-aware light/dark theme, a one-click theme switch, and Device default / Light / Dark appearance preferences persisted per browser.
- Updated the service-worker cache and UI regression checks. Transfer, QR pairing, LAN adapter selection, and upload behavior remain unchanged.

## 3.0.5 — 2026-12-14

- Redesigned the transfer workspace with a clearer hierarchy, more consistent surfaces, stronger typography, and refined navigation and controls.
- Added a system-aware light/dark theme, a one-click theme switch, and Device default / Light / Dark appearance preferences persisted per browser.
- Updated the service-worker cache and UI regression checks. Transfer, QR pairing, LAN adapter selection, and upload behavior remain unchanged.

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
