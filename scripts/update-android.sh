#!/data/data/com.termux/files/usr/bin/bash
set -Eeuo pipefail

APP_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
if [[ ! -d "$APP_DIR/.git" ]]; then
  echo "This installation was not created from the GitHub installer."
  echo "Download the latest PocketBeam ZIP and replace the application files without deleting your data folder."
  exit 1
fi

git -C "$APP_DIR" pull --ff-only origin main
echo "PocketBeam updated. Your data folder was not changed."
echo "Start it again with: bash "$APP_DIR/scripts/start-android.sh""
