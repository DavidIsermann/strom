#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")"
cache=../../.cache
mkdir -p "$cache"
tmp="$(mktemp -d "$cache/.strom-ble.XXXXXX")"
trap 'rm -rf "$tmp"' EXIT

plutil -lint -s Info.plist
identifier="$(plutil -extract CFBundleIdentifier raw Info.plist)"
xcrun --sdk macosx swiftc -swift-version 5 -target arm64-apple-macosx11.0 \
  -module-name StromBLE -framework CoreBluetooth \
  -Xlinker -sectcreate -Xlinker __TEXT -Xlinker __info_plist -Xlinker Info.plist \
  Sensors.swift Bluetooth.swift main.swift -o "$tmp/strom-ble"
codesign --force --sign - --timestamp=none --identifier "$identifier" "$tmp/strom-ble"
codesign --verify --strict "$tmp/strom-ble"
if [[ ! -x "$cache/strom-ble" ]] || ! cmp -s "$tmp/strom-ble" "$cache/strom-ble"; then
  mv -f "$tmp/strom-ble" "$cache/strom-ble"
fi
