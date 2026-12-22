#!/usr/bin/env bash
# Builds Thumb Flow from this checkout and installs it into /Applications.
# An app built on your own Mac is not quarantined, so Gatekeeper does not block it.
set -euo pipefail
cd "$(dirname "$0")/.."

fail() { printf '\n%s\n' "$*" >&2; exit 1; }

[ "$(uname -s)" = Darwin ] || fail "This script is for macOS."
command -v node >/dev/null || fail "Node.js 20 or newer is required: https://nodejs.org/en/download"
[ "$(node -p 'process.versions.node.split(".")[0]')" -ge 20 ] || fail "Node.js 20 or newer is required, you have $(node -v)."

npm ci --no-audit --no-fund
npx electron-builder --mac dir --publish never

app="$(ls -dt dist/mac*/"Thumb Flow.app" | head -n 1)"
osascript -e 'quit app "Thumb Flow"' >/dev/null 2>&1 || true
rm -rf "/Applications/Thumb Flow.app"
ditto "$app" "/Applications/Thumb Flow.app"
open "/Applications/Thumb Flow.app"

printf '\nInstalled. Allow Microphone and Accessibility when macOS asks, then hold Cmd + Control and speak.\n'
