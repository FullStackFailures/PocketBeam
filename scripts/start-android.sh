#!/data/data/com.termux/files/usr/bin/bash
set -Eeuo pipefail

APP_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$APP_DIR"

if ! command -v node >/dev/null 2>&1; then
  echo "Installing Node.js for Termux..."
  pkg install -y nodejs-lts
fi

LEGACY_DIR="$APP_DIR/data"
HAS_LEGACY_DATA=0
for folder in files metadata notes transfers; do
  if [[ -d "$LEGACY_DIR/$folder" ]] && find "$LEGACY_DIR/$folder" -type f -print -quit 2>/dev/null | grep -q .; then
    HAS_LEGACY_DATA=1
    break
  fi
done

if (( HAS_LEGACY_DATA )); then
  export POCKETBEAM_DATA_DIR="$LEGACY_DIR"
  echo "Using your existing PocketBeam library. Existing files and notes will stay in place."
elif [[ -d "$HOME/storage/shared" ]]; then
  export POCKETBEAM_DATA_DIR="$HOME/storage/shared/PocketBeam/data"
else
  export POCKETBEAM_DATA_DIR="$HOME/.local/share/pocketbeam/data"
  echo "Shared storage is not available. Files will stay in Termux storage."
  echo "To access them from Android's Files app, run: termux-setup-storage"
fi

mkdir -p "$POCKETBEAM_DATA_DIR"
export POCKETBEAM_AUTO_OPEN=1
echo "PocketBeam data folder: $POCKETBEAM_DATA_DIR"
exec node "$APP_DIR/server.js"
