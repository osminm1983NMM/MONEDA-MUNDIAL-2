#!/usr/bin/env bash
# Proposed bounded runtime dependency batch, no sudo, no boot, no APK.
set -euo pipefail
[[ $# == 1 && "$1" == MWD_EMULATOR_LIBRARY_BATCH_AUTHORIZED ]] || exit 2
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted && "$(id -u)" != 0 ]] || exit 2
: "${RUNNER_TEMP:?}" "${ANDROID_HOME:?}"
work="$(mktemp -d "$RUNNER_TEMP/mwd-runtime.XXXXXXXX")"
trap 'rm -rf -- "$work"' EXIT
cd "$work"
# Explicit allowlist; no automatic execution of arbitrary dependency names.
for package in libpulse0 libsndfile1 libflac14 libogg0 libvorbis0a libvorbisenc2 libopus0 libmpg123-0t64 libmp3lame0 libasyncns0; do
  if dpkg-query -W -f='${db:Status-Status}' "$package" 2>/dev/null | grep -qx installed; then continue; fi
  candidate="$(apt-cache policy "$package" | awk '$1 == "Candidate:" {print $2}')"
  [[ -n "$candidate" && "$candidate" != "(none)" ]] || { echo "BLOCKED: no official candidate for $package"; exit 1; }
  apt-get download "$package=$candidate"
  shopt -s nullglob
  files=("$package"_*.deb)
  [[ ${#files[@]} == 1 ]]
  [[ "$(dpkg-deb -f "${files[0]}" Package)" == "$package" ]]
  [[ "$(dpkg-deb -f "${files[0]}" Architecture)" == amd64 ]]
  dpkg-deb -f "${files[0]}" Package Version
  dpkg-deb -x "${files[0]}" "$work/root"
done
lib="$work/root/usr/lib/x86_64-linux-gnu"
sdk="$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager"
"$sdk" --sdk_root="$ANDROID_HOME" --install emulator </dev/null
emu="$ANDROID_HOME/emulator/emulator"
# Match the SDK launcher's bundled library layout for direct linker inspection.
sdkroot="$(realpath "$ANDROID_HOME/emulator")"
paths=("$lib" "$lib/pulseaudio")
for rel in lib64 lib64/qt/lib lib64/gles_swiftshader lib64/gles_angle lib64/vulkan qemu/linux-x86_64; do
  if [[ -d "$sdkroot/$rel" ]]; then
    resolved="$(realpath "$sdkroot/$rel")"
    [[ "$resolved" == "$sdkroot/"* ]] || exit 1
    paths+=("$resolved")
  fi
done
export LD_LIBRARY_PATH="$(IFS=:; echo "${paths[*]}")"
printf 'Reviewed library search path: %s\n' "$LD_LIBRARY_PATH"
qemu="$ANDROID_HOME/emulator/qemu/linux-x86_64/qemu-system-x86_64"
[[ -f "$qemu" ]]
# Inspect trusted SDK binaries only, report all unresolved libraries before execution.
report="$work/linker-report.txt"
ldd "$qemu" > "$report" 2>&1
cat "$report"
if grep -q 'not found' "$report"; then
  echo 'BLOCKED: unresolved runtime libraries; see complete report above'
  exit 1
fi
"$emu" -version
grep '^Pkg.Revision=' "$ANDROID_HOME/emulator/source.properties"
help="$("$emu" -help-accel 2>&1)"
printf '%s\n' "$help"
grep -Eiq '(^|[[:space:]])off([[:space:][:punct:]]|$)' <<< "$help"
echo 'Runtime batch inspection completed; no boot or APK acceptance.'
