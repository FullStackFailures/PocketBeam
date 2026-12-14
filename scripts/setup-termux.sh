#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
termux-setup-storage
pkg update -y
pkg install -y nodejs-lts
mkdir -p "/storage/emulated/0/Galaxy Experience/PocketBeam"
echo
printf 'Termux Node.js setup is ready.\n'
printf 'Extract the PocketBeam v2 ZIP into:\n/storage/emulated/0/Galaxy Experience/PocketBeam\n'
printf 'Then run: cd "/storage/emulated/0/Galaxy Experience/PocketBeam" && bash start.sh\n'
