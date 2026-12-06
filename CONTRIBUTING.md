# Contributing to PocketBeam

Thanks for taking the time to improve PocketBeam. Small, focused, reproducible contributions are easiest to review.

## Before opening an issue

- Search existing issues to avoid duplicates.
- Include your Android version, Termux version, Node.js version, browser, and whether the host and client are on Wi-Fi or a phone hotspot.
- Include exact reproduction steps and the relevant terminal output. Remove session keys, pairing URLs, personal file names, and private network details before sharing logs.

## Development setup

PocketBeam requires Node.js 18 or newer and has no runtime npm dependencies.

```bash
git clone https://github.com/FullStackFailures/PocketBeam.git
cd PocketBeam
node --test
```

Run the server locally with `npm start` or `node server.js`. Tests use Node.js's built-in test runner; no external test framework is required.

## Contribution guidelines

- Keep changes scoped to one bug or feature where possible.
- Preserve the dependency-free runtime unless a dependency is clearly justified.
- Do not buffer complete large uploads in memory; preserve streaming and bounded-concurrency behavior.
- Treat filenames and folder-relative paths as untrusted input.
- Keep authentication checks on protected API routes and do not weaken the security headers without a documented reason.
- Keep browser clipboard access user-initiated.
- Update `README.md`, `SECURITY.md`, `PRIVACY.md`, or `CHANGELOG.md` when behavior, data handling, security assumptions, or release details change.
- Add or update tests for behavior changes.

## Before submitting a pull request

```bash
node --test
git diff --check
```

In the pull request description, explain the problem, the approach, how it was tested, and any known browser or Android limitations. Include screenshots only when they clarify a UI change and do not expose private data.

## Security reports

Do not post pairing keys, private files, or actionable vulnerability details in public issues. Use GitHub's private vulnerability reporting feature when enabled for this repository.
