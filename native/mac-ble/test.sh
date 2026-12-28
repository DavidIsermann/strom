#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

xcrun --sdk macosx swiftc -swift-version 5 -warnings-as-errors -D FAKE_BLE \
  Sensors.swift Bluetooth.swift main.swift tests/FakeBluetooth.swift -o "$tmp/fake"
linked="$(otool -L "$tmp/fake")"
if [[ "$linked" == *CoreBluetooth.framework* ]]; then
  echo "Unerwartete CoreBluetooth-Abhängigkeit im Test." >&2
  exit 1
fi
node tests/stdio.mjs "$tmp/fake"
