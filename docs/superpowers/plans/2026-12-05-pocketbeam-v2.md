# PocketBeam v2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Upgrade PocketBeam into a fast, folder-aware local transfer hub with resumable controls, live device presence, shared clipboard, and a production-quality mobile-first AMOLED interface.

**Architecture:** Keep the existing built-in Node HTTP server and persistent v1 data model. Add manifest-backed chunk uploads, authenticated SSE events, heartbeat presence, and volatile shared clipboard state; replace only the client interface and assets.

**Tech Stack:** Node.js >=18 built-ins, HTML, CSS, browser JavaScript, Node test runner.

**Spec:** `docs/superpowers/specs/2026-12-05-pocketbeam-v2-design.md`

## Global Constraints
- No npm runtime dependencies; no paid API, cloud service, database or build step.
- Preserve existing `data/files`, `data/metadata` and `data/notes`.
- Default chunk size 4 MiB; client concurrency max two files and three chunks per file.
- Presence heartbeat every 15 seconds; server expiry after 45 seconds.
- Existing v1 endpoints and stored data remain compatible.

## Review Focus
- Malformed / traversal relative paths: add sanitization assertions in the transfer API tests.
- Duplicate or out-of-order chunks: verify idempotence and correct assembly.
- Interrupted / cancelled uploads: verify incomplete state and cleanup.
- Stale or disconnected browser sessions: verify device expiry and SSE closure.
- Unauthorized event/chunk/clipboard requests: verify 401 behavior.

---

### Task 1: Transfer API and filesystem lifecycle

**Files:**
- Modify: `server.js`
- Test: `test/server.test.js`

**Interfaces:**
- `safeRelativePath(input)` returns a sanitized relative path with no empty, `.` or `..` segments.
- `POST /api/transfers` accepts `{name, relativePath, size, mimeType, lastModified}` and returns `{transfer}`.
- `GET /api/transfers` returns `{transfers}`; `GET /api/transfers/:id` returns `{transfer}`.
- `PUT /api/transfers/:id/chunks/:index` accepts one raw chunk.
- `POST /api/transfers/:id/complete` returns `{file}`; `DELETE /api/transfers/:id` cancels the transfer.

- [ ] Write tests for path sanitization, create/list/resume state, unauthorized chunk requests, duplicate/out-of-range chunks, missing-chunk completion, correct chunk assembly/hash/metadata, Range reading, and cancellation cleanup.
- [ ] Run `node --test` and confirm new assertions fail before implementation.
- [ ] Implement bounded streaming chunk writes, manifest persistence, 24-hour stale cleanup, atomic file metadata, and SSE `file-added`/`file-deleted` notifications.
- [ ] Run `node --test` and confirm all transfer API tests pass.

### Task 2: Live presence, SSE and shared clipboard

**Files:**
- Modify: `server.js`
- Test: `test/server.test.js`

**Interfaces:**
- `POST /api/presence` accepts `{deviceId, name, kind}` and returns `{devices}`.
- `GET /api/devices` returns active device records.
- `GET /api/events?key=...` is an authenticated `text/event-stream` endpoint.
- `GET /api/clipboard` returns `{clipboard}`; `POST /api/clipboard` accepts `{text, deviceId, deviceName}`.

- [ ] Write tests for presence registration/update/expiry, SSE event delivery, authenticated stream access, clipboard size validation and broadcast.
- [ ] Run tests and confirm they fail for absent endpoints.
- [ ] Implement bounded in-memory presence/clipboard state, SSE client cleanup, heartbeat events and explicit event serialization.
- [ ] Run `node --test` and confirm all new service tests pass.

### Task 3: Transfer client and controls

**Files:**
- Modify: `public/app.js`
- Modify: `public/index.html`
- Test: existing server tests plus browser static/syntax checks.

**Interfaces:**
- `uploadFiles(files)` creates/resumes matching transfer manifests, uploads missing chunks, assembles completed files, and refreshes the file library.
- Task state supports `pending`, `uploading`, `paused`, `completed`, `failed`, and `cancelled`.
- Folder input preserves `webkitRelativePath`; active tasks expose pause/resume/cancel/retry controls.

- [ ] Add testable browser logic boundaries where practical and check no code path uses remote resources.
- [ ] Implement bounded chunk workers, retries, live progress/speed/ETA, pause/resume/cancel, and same-file resume matching.
- [ ] Implement presence heartbeat, SSE reconnection, connected-device rendering, and real-time clipboard sharing/copy actions.
- [ ] Run `node --check public/app.js` and server tests.

### Task 4: UI redesign and delivery docs

**Files:**
- Modify: `public/index.html`, `public/styles.css`, `public/manifest.webmanifest`, `public/sw.js`, `README.md`, `CHANGELOG.md`, `SECURITY.md`
- Modify: `package.json`

- [ ] Replace decorative hero artwork with a task-first layout and semantic SVG icons.
- [ ] Add mobile-first layout, 48 px touch controls, high contrast, keyboard focus, reduced-motion behavior and clear loading/empty/error states.
- [ ] Update app version/cache names and Termux update instructions while preserving user data.
- [ ] Run all tests, static checks and responsive layout checks at 375 px and landscape where browser tooling is available.
- [ ] Package `PocketBeam-Termux-v2.0.0.zip` and verify archive contents.
