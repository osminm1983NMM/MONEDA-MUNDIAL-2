#!/usr/bin/env bash
# Draft; not executed. Disposable hosted runner only. Separate approval required.
# Package acquisition only: no emulator boot, APK, application or financial data.
set -euo pipefail
umask 077
[[ $# == 3 && "$1" == MWD_REVIEWED_SDK_PROVISION_AUTHORIZED ]] || exit 2
emu_rev="$2"
image_rev="$3"
[[ "$emu_rev" =~ ^[0-9]+(\.[0-9]+){1,3}$ && "$image_rev" =~ ^[0-9]+(\.[0-9]+){0,3}$ ]] || exit 2
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted && "$(id -u)" != 0 ]] || exit 2
: "${ANDROID_HOME:?existing SDK required}" "${RUNNER_TEMP:?}"
[[ "$(uname -s)" == Linux && "$(uname -m)" == x86_64 ]] || exit 2
[[ -c /dev/kvm && -r /dev/kvm && -w /dev/kvm ]] || { echo 'BLOCKED: ordinary KVM access required before provisioning'; exit 1; }
for var in ANDROID_SERIAL ADB_SERVER_SOCKET ANDROID_ADB_SERVER_ADDRESS ANDROID_ADB_SERVER_PORT; do
  [[ -z "${!var:-}" ]] || exit 2
done
sdk="$(realpath "$ANDROID_HOME")"
manager="$sdk/cmdline-tools/latest/bin/sdkmanager"
[[ -x "$manager" ]] || exit 2
work="$(mktemp -d "$RUNNER_TEMP/mwd-sdk-plan.XXXXXXXX")"
trap 'rm -rf -- "$work"' EXIT
mkdir "$work/home"
# API 35 x86_64 Google APIs is a proposed test image, not an approved dependency.
image='system-images;android-35;google_apis;x86_64'
clean=(env -i PATH=/usr/bin:/bin HOME="$work/home" ANDROID_USER_HOME="$work/home" ANDROID_HOME="$sdk" ANDROID_SDK_ROOT="$sdk" LC_ALL=C)
if [[ -n "${JAVA_HOME:-}" ]]; then clean+=("JAVA_HOME=$JAVA_HOME"); fi
"${clean[@]}" timeout 120 "$manager" --sdk_root="$sdk" --list --channel=0 > "$work/catalog"
# Require an exact available or installed reviewed package/version pair.
for pair in "emulator|$emu_rev" "$image|$image_rev"; do
  package="${pair%|*}"
  revision="${pair##*|}"
  awk -F '|' -v p="$package" -v v="$revision" '
    {gsub(/^[ \t]+|[ \t]+$/, "", $1);gsub(/^[ \t]+|[ \t]+$/, "", $2)}
    $1 == p && $2 == v {found=1}
    END {exit !found}
  ' "$work/catalog" || { echo "BLOCKED: reviewed SDK revision not listed: $package"; exit 1; }
done
# sdkmanager installs the catalog's selected version, not an immutable pin.
# Recheck the actual installed revision and reject any mismatch; never autoaccept licenses.
"${clean[@]}" timeout 600 "$manager" --sdk_root="$sdk" --install --channel=0 emulator "$image" </dev/null
grep -Fxq "Pkg.Revision=$emu_rev" "$sdk/emulator/source.properties"
grep -Fxq "Pkg.Revision=$image_rev" "$sdk/system-images/android-35/google_apis/x86_64/source.properties"
[[ -x "$sdk/emulator/emulator" && -f "$sdk/system-images/android-35/google_apis/x86_64/system.img" ]]
echo 'SDK packages provisioned and revisions checked. Separate isolated acceleration and boot acceptance pending.'
