#!/usr/bin/env bash
# Builds Thumb Flow from this checkout and installs it.
# Debian/Ubuntu/Mint: builds and installs a .deb. Anything else: builds an AppImage.
set -euo pipefail
cd "$(dirname "$0")/.."

say() { printf '\n\033[1;35m%s\033[0m\n' "$*"; }
fail() { printf '\n%s\n' "$*" >&2; exit 1; }

[ "$(uname -s)" = Linux ] || fail "This script is for Linux."
command -v node >/dev/null || fail "Node.js 20 or newer is required: https://nodejs.org/en/download"
[ "$(node -p 'process.versions.node.split(".")[0]')" -ge 20 ] || fail "Node.js 20 or newer is required, you have $(node -v)."

say "Downloading dependencies"
npm ci --no-audit --no-fund

if command -v apt-get >/dev/null; then
  say "Building the package"
  npx electron-builder --linux deb --publish never
  say "Installing (asks for your password)"
  sudo apt-get install -y xdotool "$(realpath "$(ls -t dist/*.deb | head -n 1)")"
  say "Done. Open Thumb Flow from your applications menu."
else
  say "Building the AppImage"
  npx electron-builder --linux AppImage --publish never
  app="$(realpath "$(ls -t dist/*.AppImage | head -n 1)")"
  chmod +x "$app"
  command -v xdotool >/dev/null || say "Install 'xdotool' with your package manager: it is what pastes the text."
  say "Done. Run: $app"
fi

if [ "${XDG_SESSION_TYPE:-}" = wayland ]; then
  say "You are on Wayland, which blocks global hotkeys. For the full experience choose an X11/Xorg session at login."
fi
