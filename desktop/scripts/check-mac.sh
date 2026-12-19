#!/usr/bin/env bash
# Prüft das macOS-Paket so, wie es Nutzer herunterladen (CI): DMG einhängen, Sidera.app kopieren, Architekturen,
# Signatur (sonst meldet macOS „beschädigt“), Mindestversion, Gatekeeper-Einschätzung mit Download-Markierung
# und Starttest (Apple Silicon und – über Rosetta – Intel).
# Aufruf: bash desktop/scripts/check-mac.sh desktop/release
set -euo pipefail
REL="$1"; DMG=$(ls "$REL"/*.dmg | head -1); MNT="$(mktemp -d)/dmg"; DST="$(mktemp -d)"
echo "== DMG: $DMG"
hdiutil attach -nobrowse -readonly -mountpoint "$MNT" "$DMG" >/dev/null
ls -la "$MNT"
test -f "$MNT/Sidera öffnen – bitte lesen.txt" || { echo "Anleitung fehlt im DMG"; exit 1; }
cp -R "$MNT/Sidera.app" "$DST/"; hdiutil detach "$MNT" >/dev/null
APP="$DST/Sidera.app"; BIN="$APP/Contents/MacOS/Sidera"
echo "== Architekturen: $(lipo -archs "$BIN")"
lipo -archs "$BIN" | grep -q x86_64 && lipo -archs "$BIN" | grep -q arm64
echo "== Mindestversion macOS: $(/usr/libexec/PlistBuddy -c 'Print :LSMinimumSystemVersion' "$APP/Contents/Info.plist")  (dieser Rechner: $(sw_vers -productVersion))"
echo "== Signatur"
codesign -dv "$APP" 2>&1 | grep -E 'Identifier|Signature|TeamIdentifier|flags' || true
codesign --verify --deep --strict --verbose=2 "$APP"
echo "== Gatekeeper (wie nach dem Herunterladen)"
xattr -w com.apple.quarantine "0081;$(printf %x "$(date +%s)");Safari;" "$APP"
spctl --assess --type execute -vv "$APP" 2>&1 || true
xattr -dr com.apple.quarantine "$APP"
cd "$(dirname "$0")/.."
npm i --no-save --no-audit --no-fund playwright-core@1 >/dev/null
echo "== Start (native: $(uname -m))"
node scripts/smoke.js "$BIN"
if arch -x86_64 /usr/bin/true 2>/dev/null; then
  W="$DST/sidera-x64.sh"; printf '#!/bin/sh\nexec arch -x86_64 "%s" "$@"\n' "$BIN" > "$W"; chmod +x "$W"
  echo "== Start (Intel über Rosetta)"
  node scripts/smoke.js "$W"
else
  echo "== Rosetta nicht verfügbar – Intel-Start übersprungen"
fi
echo "macOS-Paket in Ordnung"
