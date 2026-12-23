#!/usr/bin/env bash
# Preflight only. Does not start emulator, install APK or modify networking.
set -euo pipefail
[[ $# == 1 && "$1" == MWD_EMULATOR_PREFLIGHT_AUTHORIZED ]] || exit 2
: "${ANDROID_HOME:?Android SDK required}"
for tool in adb emulator; do
  case "$tool" in adb) p="$ANDROID_HOME/platform-tools/adb";; emulator) p="$ANDROID_HOME/emulator/emulator";; esac
  [[ -x "$p" ]] || { echo "BLOCKED: missing $tool"; exit 1; }
done
[[ "$(uname -s)" == Linux && "$(uname -m)" == x86_64 ]] || { echo "BLOCKED: unsupported host"; exit 1; }
[[ -c /dev/kvm && -r /dev/kvm && -w /dev/kvm ]] || { echo "BLOCKED: KVM unavailable"; exit 1; }
"$ANDROID_HOME/emulator/emulator" -accel-check
# Do not attach to existing ADB servers or devices during preflight.
[[ -z "${ADB_SERVER_SOCKET:-}" && -z "${ANDROID_SERIAL:-}" ]] || { echo "BLOCKED: existing target configuration"; exit 1; }
echo "PASS host prerequisites only; emulator isolation, image, ABI and runtime acceptance remain pending."
