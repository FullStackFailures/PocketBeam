#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is missing. Run: pkg install nodejs-lts"
  exit 1
fi
mkdir -p data/files data/metadata data/notes data/transfers
export POCKETBEAM_DATA_DIR="${POCKETBEAM_DATA_DIR:-$(pwd)/data}"
export POCKETBEAM_AUTO_OPEN="${POCKETBEAM_AUTO_OPEN:-1}"
exec node server.js
