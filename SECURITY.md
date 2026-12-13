# Security model and safe use

PocketBeam is a convenience tool for a trusted local network, not a hardened internet-facing file service.

## Included safeguards

- A random session key is generated each time the host starts.
- Protected API routes compare the supplied key using a constant-time byte comparison.
- Uploads are streamed to disk in bounded chunks; a complete large file is never buffered into server memory.
- Uploads have no application-imposed per-file size cap by default. Available storage, filesystem limits and JavaScript's safe integer range are the practical bounds. Set `MAX_FILE_MB` to a positive value to opt into a cap.
- Large transfers stage chunks on disk. Final assembly flushes and removes source chunks in batches to avoid requiring a second full-size copy; always leave free storage for temporary transfer data and filesystem overhead.
- Chunk indexes and expected chunk lengths are validated. Transfer manifests expire after 24 hours.
- Relative folder paths are normalized; empty, current and parent path segments are discarded.
- Original file names are metadata only and never used as disk paths. Stored objects use generated UUID names.
- Files are served with `X-Content-Type-Options: nosniff` and safe download disposition by default.
- Only a short allowlist of image, audio, video, PDF and plain-text types can be rendered inline.
- No permissive CORS policy is enabled; security headers and a restrictive content security policy are sent.
- Presence data is held in memory and expires after 45 seconds without a heartbeat. Shared clipboard text is held in memory and cleared on restart.
- The pairing QR code is generated locally. It does not send the session key to a QR hosting service.

## Access model

The host creates a random session key on startup. The pairing link includes that key so a connected browser can authenticate without asking the user to type it.

**Treat the pairing link like a password.** Anyone who has it can list, upload, download and delete files, and read or modify saved notes and shared clipboard content during that host session. Share it only with people you trust. Restarting the host creates a new key and invalidates old links.

## Important limitations

- HTTP is not encrypted. A person who can observe the local network may be able to capture the pairing key, clipboard text or file contents.
- Anyone with the pairing link/key has full access to the active PocketBeam library. The application does not currently provide individual user accounts, per-device permissions or selective revocation.
- Presence represents browsers that have opened the app; it is not authenticated hardware discovery or a scan of every device on the Wi-Fi network.
- Browser clipboard access is user-initiated; PocketBeam does not silently read the operating-system clipboard.
- Completed files and saved notes remain stored after the server stops. Incomplete transfer chunks are removed after 24 hours.
- Windows Firewall may need to allow PocketBeam on Private networks for other devices on the same LAN to connect.
- iPhone and iPad are supported as Safari clients, not as hosts for the Node.js server.
- The host and clients should use a trusted private network. Guest Wi-Fi networks may block device-to-device traffic.

**Never port-forward this service, expose it directly to the public internet, or run it on a network you do not trust.** For sensitive files or untrusted networks, use a transfer service with authenticated users and end-to-end encryption.
