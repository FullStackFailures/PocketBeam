# PocketBeam v2 — Design

## Intent
Upgrade the working Termux-hosted PocketBeam v1 into a more capable local-network transfer utility without increasing its operational cost or making installation harder. The primary users are the phone owner and browsers they intentionally pair on the same Wi-Fi/hotspot.

## Goals
- Preserve the existing Node.js built-in-only server and on-device data directory so the upgrade can replace source files without losing existing v1 data.
- Make multi-file and folder uploads faster through concurrent, 4 MiB resumable chunks.
- Provide pause, resume, cancel, retry, byte progress, throughput and ETA for active uploads.
- Resume a previous partial upload when the user reselects the same file (name, relative path, size and last-modified timestamp match).
- Preserve uploaded folder paths as metadata and in the file browser.
- Show actively connected PocketBeam browser sessions using heartbeat presence (not a subnet scan).
- Share a live text clipboard through server-sent events; the user explicitly chooses when to paste/copy to the operating-system clipboard.
- Replace the decorative v1 landing art with a focused, AMOLED-first utility interface that scales from mobile to desktop, uses consistent SVG icons, accessible touch targets, useful empty/error/loading states, and reduced-motion support.
- Keep the app fully local: no external API, account, cloud storage, database, paid hosting or runtime dependency.

## Non-goals
- Public internet file sharing, port forwarding, TURN servers or cloud relay.
- Scanning the Wi-Fi subnet or claiming to discover devices that have not opened PocketBeam.
- Background uploads after the browser or server is closed.
- Reading the system clipboard silently; browser clipboard permissions remain user-controlled.
- ZIP creation/download of whole folders in v2; folder hierarchy is preserved for the received files.
- End-to-end encryption over plain HTTP. The app remains for trusted private networks only.

## Approaches considered
1. **Built-in HTTP + SSE + chunk endpoints (selected):** extend the existing Node server; use SSE for presence/file/clipboard events and authenticated JSON/chunk endpoints for operations. This fits Termux, uses no install step, and keeps resource use low.
2. **WebSocket server:** richer bidirectional messaging, but introduces a runtime package and extra lifecycle complexity for a small LAN utility. Not justified for the current feature set.
3. **WebRTC peer-to-peer mesh:** reduces server file I/O but requires signaling, peer coordination, and difficult network edge cases; it also conflicts with the phone-as-host storage model. Not selected.

## UX / visual direction
A restrained AMOLED utility interface: near-black canvas, layered graphite surfaces, cool neutral text, one muted blue accent for primary actions, and semantic green/amber/red only for status. Use system typography, a consistent inline SVG icon set, 8 px spacing rhythm, clear hierarchy, no decorative gradients/orbits/stock artwork, and no emoji icons. Mobile prioritizes upload, live clipboard, device status and recent files; desktop uses a two-column workspace. All core controls remain usable at 375 px and in landscape.

## Architecture and behavior
- `POST /api/transfers` creates or reuses a manifest-backed transfer; `GET /api/transfers` and `GET /api/transfers/:id` expose completed chunk indexes; `PUT /api/transfers/:id/chunks/:index` writes one bounded chunk; `POST /api/transfers/:id/complete` verifies all chunks and assembles the existing file/meta format; `DELETE /api/transfers/:id` cancels and cleans up.
- Default chunk size is 4 MiB. Browser concurrency is bounded to two files and three chunks per file. The app retries transient chunk failures, supports in-session pause/resume and cancellation, and reuses matching unfinished server transfers after a file is reselected.
- Transfer sessions older than 24 hours are eligible for cleanup. Existing v1 files and notes remain readable and deletable.
- `POST /api/presence` heartbeats a browser identity every 15 seconds. The server expires clients after 45 seconds and emits `devices` events. This is a list of active PocketBeam clients, not a full LAN scan.
- `GET /api/events?key=...` streams authenticated server events. The client reconnects automatically.
- `GET/POST /api/clipboard` exposes the latest in-memory shared clipboard text. A clipboard event is pushed to all connected clients. Clipboard state is intentionally volatile across server restarts; existing persistent notes remain the durable history.
- Existing `/api/upload`, `/api/files`, `/api/notes`, content Range support and the session token remain backward compatible.

## Constraints
- Node.js >=18, no npm dependencies.
- Existing Termux project directory convention: `/storage/emulated/0/Galaxy Experience/PocketBeam`.
- Persistent user files remain under `data/`; upgrading must not delete them.
- All JSON mutations validate bounds and IDs; all file names and relative paths are sanitized; chunk bodies are size-limited; all API actions except `/api/health` require the session token.

## Acceptance criteria
- Full test suite passes, including authentication, chunk upload/completion/Range reads, incomplete/cancelled transfers, relative path sanitization, live presence, SSE delivery, clipboard propagation, legacy uploads and notes.
- No production or client source relies on npm packages or third-party remote resources.
- UI presents honest online device state, accessible controls and useful transfer progress; it has no inert buttons.
- ZIP contains complete source, update instructions, tests, and a v1 data-preservation warning.
