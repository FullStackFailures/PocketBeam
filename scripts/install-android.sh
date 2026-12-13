#!/data/data/com.termux/files/usr/bin/bash
set -Eeuo pipefail

if [[ -z "${TERMUX_VERSION:-}" ]]; then
  echo "This installer is for Termux on Android."
  echo "For Windows use Start-PocketBeam.bat; for Linux use start-pocketbeam.sh."
  exit 1
fi

echo "PocketBeam Android setup"
echo "Termux may ask you to grant shared-storage access. Choose Allow so received files are visible in Android's Files app."
termux-setup-storage || true

pkg update -y
pkg install -y git nodejs-lts

INSTALL_DIR="${POCKETBEAM_HOME:-$HOME/PocketBeam}"
if [[ -d "$INSTALL_DIR/.git" ]]; then
  echo "Updating the existing PocketBeam installation..."
  git -C "$INSTALL_DIR" pull --ff-only origin main
elif [[ -e "$INSTALL_DIR" ]]; then
  echo "The folder $INSTALL_DIR already exists but is not a Git checkout."
  echo "Move or rename that folder, then run the installer again. Your files have not been changed."
  exit 1
else
  git clone --depth 1 https://github.com/FullStackFailures/PocketBeam.git "$INSTALL_DIR"
fi

mkdir -p "$HOME/storage/shared/PocketBeam/data" 2>/dev/null || true
cd "$INSTALL_DIR"
exec bash scripts/start-android.sh
