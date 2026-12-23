#!/usr/bin/env bash
# Read-only local Ubuntu readiness diagnostic. No sudo, installation or boot.
set -eu
[[ $# == 1 && "$1" == MWD_LOCAL_READONLY_AUTHORIZED ]] || exit 2
[[ "$(uname -s)" == Linux ]] || { echo 'BLOCKED: Linux required'; exit 1; }
printf 'Architecture: %s\n' "$(uname -m)"
if grep -Eq '(^|[[:space:]])(vmx|svm)([[:space:]]|$)' /proc/cpuinfo; then echo 'CPU virtualization flag: present'; else echo 'CPU virtualization flag: absent'; fi
if [[ ! -c /dev/kvm ]]; then echo 'BLOCKED: KVM device missing'; exit 1; fi
stat -c 'KVM permissions: %a; group: %G' /dev/kvm
if [[ ! -r /dev/kvm || ! -w /dev/kvm ]]; then echo 'BLOCKED: current user lacks KVM access'; exit 1; fi
echo 'KVM device access: present'
if command -v emulator >/dev/null 2>&1; then emulator -accel-check; elif [[ -n "${ANDROID_HOME:-}" && -x "$ANDROID_HOME/emulator/emulator" ]]; then "$ANDROID_HOME/emulator/emulator" -accel-check; else echo 'BLOCKED: Android emulator not installed or not configured'; exit 1; fi
echo 'Readiness diagnostic completed; no boot or APK acceptance.'
