#!/usr/bin/env bash
# Disposable hosted runner only; no emulator boot or APK operations.
set -euo pipefail
[[ $# == 1 && "$1" == MWD_EMULATOR_PROVISION_AUTHORIZED ]] || exit 2
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted ]] || exit 2
: "${ANDROID_HOME:?SDK required}" "${RUNNER_TEMP:?temporary directory required}"
[[ "$(uname -s)" == Linux && "$(uname -m)" == x86_64 ]] || exit 1
[[ -c /dev/kvm && -r /dev/kvm && -w /dev/kvm ]] || { echo 'BLOCKED: KVM inaccessible before provisioning'; exit 1; }
sdk="$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager"
[[ -x "$sdk" ]] || { echo 'BLOCKED: sdkmanager unavailable'; exit 1; }
[[ -z "${ADB_SERVER_SOCKET:-}" && -z "${ANDROID_SERIAL:-}" ]] || exit 1
# Install only official emulator package; no system image until ABI and revision reviewed.
"$sdk" --sdk_root="$ANDROID_HOME" --install emulator </dev/null
test -x "$ANDROID_HOME/emulator/emulator"
"$ANDROID_HOME/emulator/emulator" -version
"$ANDROID_HOME/emulator/emulator" -accel-check
grep -E '^Pkg.Revision=' "$ANDROID_HOME/emulator/source.properties"
echo 'PASS emulator tool provisioning and acceleration only; image, boot and APK acceptance pending.'
