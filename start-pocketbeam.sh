#!/usr/bin/env bash
set -Eeuo pipefail

PROJECT_ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_ROOT"

NODE_BIN="$(command -v node || true)"
NODE_MAJOR=0
if [[ -n "$NODE_BIN" ]]; then
  NODE_MAJOR="$("$NODE_BIN" -p 'Number(process.versions.node.split(".")[0])' 2>/dev/null || printf '0')"
fi

if [[ ! "$NODE_MAJOR" =~ ^[0-9]+$ ]] || (( NODE_MAJOR < 20 )); then
  echo "PocketBeam needs Node.js 20 or newer."
  echo "Downloading the current Node.js LTS runtime into your user cache (no sudo required)..."

  OS_NAME="$(uname -s)"
  MACHINE="$(uname -m)"
  case "$OS_NAME" in
    Linux) PLATFORM="linux" ;;
    Darwin) PLATFORM="darwin" ;;
    *) echo "Unsupported operating system: $OS_NAME"; exit 1 ;;
  esac

  case "$MACHINE" in
    x86_64|amd64) ARCH="x64" ;;
    aarch64|arm64) ARCH="arm64" ;;
    *) echo "Unsupported CPU architecture: $MACHINE"; exit 1 ;;
  esac

  for tool in curl tar; do
    if ! command -v "$tool" >/dev/null 2>&1; then
      echo "Missing required system tool: $tool. Install it with your operating system's package manager, then run this script again."
      exit 1
    fi
  done

  NODE_VERSION="$(curl -fsSL --max-time 30 https://nodejs.org/dist/index.json | sed -nE 's/.*"version":"([^"]+)".*"lts":"[^"]+".*/\1/p' | head -n 1)"
  if [[ -z "$NODE_VERSION" ]]; then
    echo "Could not identify the current Node.js LTS release. Check your internet connection and try again."
    exit 1
  fi

  CACHE_ROOT="${XDG_CACHE_HOME:-$HOME/.cache}/pocketbeam/runtime"
  RUNTIME_DIR="$CACHE_ROOT/node-$NODE_VERSION-$PLATFORM-$ARCH"
  NODE_BIN="$RUNTIME_DIR/bin/node"
  if [[ ! -x "$NODE_BIN" ]]; then
    mkdir -p "$CACHE_ROOT"
    ARCHIVE="node-$NODE_VERSION-$PLATFORM-$ARCH.tar.xz"
    TEMP_ARCHIVE="$CACHE_ROOT/$ARCHIVE"
    CHECKSUMS_FILE="$CACHE_ROOT/SHASUMS256-$NODE_VERSION.txt"
    RELEASE_URL="https://nodejs.org/dist/$NODE_VERSION"
    curl -fL --retry 2 --connect-timeout 15 "$RELEASE_URL/$ARCHIVE" -o "$TEMP_ARCHIVE"
    curl -fsSL --retry 2 --connect-timeout 15 "$RELEASE_URL/SHASUMS256.txt" -o "$CHECKSUMS_FILE"

    EXPECTED_SHA="$(awk -v filename="$ARCHIVE" '$2 == filename { print $1 }' "$CHECKSUMS_FILE")"
    if [[ -z "$EXPECTED_SHA" ]]; then
      rm -f "$TEMP_ARCHIVE" "$CHECKSUMS_FILE"
      echo "Could not find a published checksum for the Node.js archive."
      exit 1
    fi
    if command -v sha256sum >/dev/null 2>&1; then
      ACTUAL_SHA="$(sha256sum "$TEMP_ARCHIVE" | awk '{print $1}')"
    elif command -v shasum >/dev/null 2>&1; then
      ACTUAL_SHA="$(shasum -a 256 "$TEMP_ARCHIVE" | awk '{print $1}')"
    else
      rm -f "$TEMP_ARCHIVE" "$CHECKSUMS_FILE"
      echo "A SHA-256 utility is required to verify the Node.js download."
      exit 1
    fi
    if [[ "$ACTUAL_SHA" != "$EXPECTED_SHA" ]]; then
      rm -f "$TEMP_ARCHIVE" "$CHECKSUMS_FILE"
      echo "Node.js download checksum did not match. The archive was not extracted."
      exit 1
    fi

    tar -xJf "$TEMP_ARCHIVE" -C "$CACHE_ROOT"
    rm -f "$TEMP_ARCHIVE" "$CHECKSUMS_FILE"
    EXTRACTED_DIR="$CACHE_ROOT/node-$NODE_VERSION-$PLATFORM-$ARCH"
    if [[ -d "$EXTRACTED_DIR" ]]; then
      RUNTIME_DIR="$EXTRACTED_DIR"
      NODE_BIN="$RUNTIME_DIR/bin/node"
    else
      echo "Node.js was downloaded but its runtime folder could not be located."
      exit 1
    fi
  fi
fi

if [[ ! -x "$NODE_BIN" ]]; then
  echo "Could not find a usable Node.js executable."
  exit 1
fi

echo ""
echo "Starting PocketBeam..."
echo "Your library is stored in your user data folder and is kept when you update the app."
echo "Keep this terminal open while transferring. Press Ctrl+C to stop PocketBeam."
echo ""
export POCKETBEAM_AUTO_OPEN=1
exec "$NODE_BIN" "$PROJECT_ROOT/server.js"
