#!/bin/bash
# Builds OpenRiff for the iPhone simulator, opens it, and takes pictures.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p ios-screenshots
node scripts/phone.mjs ios --debug --ci --target aarch64-sim
app=$(find apps/desktop/gen/apple/build -name '*.app' -path '*sim*' | head -1)
device=$(xcrun simctl list devices available | grep -E '^ +iPhone' | head -1 | grep -oE '[0-9A-F-]{36}')
xcrun simctl boot "$device"
xcrun simctl bootstatus "$device" -b
xcrun simctl install "$device" "$app"
xcrun simctl privacy "$device" grant microphone org.openriff.studio || true
xcrun simctl launch "$device" org.openriff.studio
sleep 15
xcrun simctl io "$device" screenshot ios-screenshots/start.png
# Still running after a while means it didn't crash.
xcrun simctl spawn "$device" launchctl list | grep org.openriff.studio
