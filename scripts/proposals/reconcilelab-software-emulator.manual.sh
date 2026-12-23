#!/usr/bin/env bash
# Disposable hosted runner: inspect official emulator support, no boot or APK.
set -euo pipefail
[[ $# == 1 && "$1" == MWD_SOFTWARE_EMULATOR_AUTHORIZED ]] || exit 2
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted && "$(id -u)" != 0 ]] || exit 2
[[ "$(uname -m)" == x86_64 && "$(uname -s)" == Linux ]] || exit 1
: "${ANDROID_HOME:?}"
[[ -z "${ADB_SERVER_SOCKET:-}" && -z "${ANDROID_SERIAL:-}" ]] || exit 1
sdk="$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager"
test -x "$sdk"
"$sdk" --sdk_root="$ANDROID_HOME" --install emulator </dev/null
emu="$ANDROID_HOME/emulator/emulator"
test -x "$emu"
"$emu" -version
grep -E '^Pkg.Revision=' "$ANDROID_HOME/emulator/source.properties"
help="$( "$emu" -help-accel 2>&1 )"
printf '%s\n' "$help"
grep -Eiq '(^|[[:space:]])off([[:space:][:punct:]]|$)' <<< "$help"
echo 'PASS: software acceleration option documented by installed emulator; boot and compatibility not established.'
