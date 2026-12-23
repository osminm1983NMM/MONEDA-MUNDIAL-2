#!/usr/bin/env bash
# Proposal: extract official Ubuntu runtime package locally; no sudo or system installation.
set -euo pipefail
[[ $# == 1 && "$1" == MWD_EMULATOR_RUNTIME_LIBRARY_AUTHORIZED ]] || exit 2
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted && "$(id -u)" != 0 ]] || exit 2
: "${RUNNER_TEMP:?}" "${ANDROID_HOME:?}"
work="$(mktemp -d "$RUNNER_TEMP/mwd-pulse.XXXXXXXX")"
trap 'rm -rf -- "$work"' EXIT
cd "$work"
apt-get download libpulse0
shopt -s nullglob
packages=(libpulse0_*.deb)
[[ ${#packages[@]} == 1 ]]
[[ "$(dpkg-deb -f "${packages[0]}" Package)" == libpulse0 ]]
[[ "$(dpkg-deb -f "${packages[0]}" Architecture)" == amd64 ]]
dpkg-deb -f "${packages[0]}" Version
dpkg-deb -x "${packages[0]}" "$work/root"
lib="$work/root/usr/lib/x86_64-linux-gnu"
test -e "$lib/libpulse.so.0"
export LD_LIBRARY_PATH="$lib:$lib/pulseaudio"
sdk="$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager"
"$sdk" --sdk_root="$ANDROID_HOME" --install emulator </dev/null
emu="$ANDROID_HOME/emulator/emulator"
"$emu" -version
grep '^Pkg.Revision=' "$ANDROID_HOME/emulator/source.properties"
"$emu" -help-accel
echo 'Runtime library and help inspection completed; no emulator boot or APK acceptance.'
