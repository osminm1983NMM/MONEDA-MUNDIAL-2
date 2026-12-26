#!/usr/bin/env bash
# Alternate official API 35 Google APIs image: read-only diagnostic only, no build or install.
set -euo pipefail
umask 077
[[ $# == 3 && "$1" == MWD_TELEPHONY_ALTERNATE_AUTHORIZED ]] || exit 2
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted && "$(id -u)" != 0 ]] || exit 2
: "${RUNNER_TEMP:?}" "${ANDROID_HOME:?}" "${JAVA_HOME:?}"
source_dir="$(realpath "$2")"
harness="$(realpath "$3")"
[[ "$source_dir" == "$(realpath "$RUNNER_TEMP")"/mwd-tracking-build.* && -f "$harness" ]] || exit 2
test "$(git -C "$source_dir" rev-parse HEAD)" = 682951d52e6a3ccc03c4b4b4ab69b1343e70e6a3
test -z "$(git -C "$source_dir" remote)"
test -z "$(git -C "$source_dir" status --porcelain --untracked-files=all)"
test "$(git -C "$source_dir" hash-object --no-filters "$source_dir/scripts/proposals/build-mwd-tracking-internal.manual.sh")" = b08af674853fb7a30b300a80a4e2ea8ce275e20e
test "$(git -C "$source_dir" hash-object --no-filters "$harness")" = 861a495702b0ad6d57de861b6639919be5618a63

work="$(mktemp -d "$RUNNER_TEMP/mwd-tracking-software.XXXXXXXX")"
pid=""
started=false
sdk="$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager"
avdmanager="$ANDROID_HOME/cmdline-tools/latest/bin/avdmanager"
adb="$ANDROID_HOME/platform-tools/adb"
emulator="$ANDROID_HOME/emulator/emulator"
export ANDROID_AVD_HOME="$work/avds"
export ANDROID_USER_HOME="$work/android-user"
export ANDROID_SERIAL=emulator-5554
mkdir -p "$ANDROID_AVD_HOME" "$ANDROID_USER_HOME"
cleanup() {
  rc=$?
  trap - EXIT
  if [[ "$started" == true ]]; then
    "$adb" -s "$ANDROID_SERIAL" emu kill >/dev/null 2>&1 || true
    kill "$pid" 2>/dev/null || true
    wait "$pid" 2>/dev/null || true
  fi
  if [[ "$rc" != 0 && -f "$work/emulator.log" ]]; then
    echo 'Emulator infrastructure tail (no UI or financial data):'
    tail -n 30 "$work/emulator.log"
  fi
  rm -rf -- "$work"
  exit "$rc"
}
trap cleanup EXIT

# Official SDK components only, with existing runner license acceptance.
# No sudo, chmod of /dev/kvm, group changes, or physical Android devices.
test -x "$sdk" && test -x "$avdmanager"
image='system-images;android-35;google_apis;x86_64'
timeout 15m "$sdk" --sdk_root="$ANDROID_HOME" --install emulator platform-tools "$image" </dev/null
test -x "$emulator" && test -x "$adb"
export PATH="$ANDROID_HOME/platform-tools:$PATH"

# Explicit runtime-library allowlist reused from the prior dependency proposal.
# Download/extract missing Ubuntu packages into temporary storage; no system package installs.
mkdir "$work/debs" "$work/libs"
(
 cd "$work/debs"
 for package in libpulse0 libsndfile1 libflac14 libogg0 libvorbis0a libvorbisenc2 libopus0 libmpg123-0t64 libmp3lame0 libasyncns0; do
   if dpkg-query -W -f='${db:Status-Status}' "$package" 2>/dev/null | grep -qx installed; then continue; fi
   candidate="$(apt-cache policy "$package" | awk '$1 == "Candidate:" {print $2}')"
   [[ -n "$candidate" && "$candidate" != "(none)" ]] || { echo "BLOCKED: missing official candidate $package" >&2; exit 3; }
   timeout 2m apt-get download "$package=$candidate"
   shopt -s nullglob
   archives=("$package"_*.deb)
   [[ "${#archives[@]}" == 1 ]]
   [[ "$(dpkg-deb -f "${archives[0]}" Package)" == "$package" ]]
   [[ "$(dpkg-deb -f "${archives[0]}" Architecture)" == amd64 ]]
   dpkg-deb -x "${archives[0]}" "$work/libs"
 done
)
sdkroot="$(realpath "$ANDROID_HOME/emulator")"
lib="$work/libs/usr/lib/x86_64-linux-gnu"
paths=("$lib" "$lib/pulseaudio")
for rel in lib64 lib64/qt/lib lib64/gles_swiftshader lib64/gles_angle lib64/vulkan qemu/linux-x86_64; do
  if [[ -d "$sdkroot/$rel" ]]; then
    resolved="$(realpath "$sdkroot/$rel")"
    [[ "$resolved" == "$sdkroot/"* ]] || exit 3
    paths+=("$resolved")
  fi
done
emulator_libs="$(IFS=:; echo "${paths[*]}")"
qemu="$sdkroot/qemu/linux-x86_64/qemu-system-x86_64"
test -f "$qemu"
LD_LIBRARY_PATH="$emulator_libs" ldd "$qemu" > "$work/linker.txt"
if grep -q 'not found' "$work/linker.txt"; then
  grep 'not found' "$work/linker.txt"
  echo 'BLOCKED: unresolved emulator runtime libraries' >&2
  exit 3
fi
LD_LIBRARY_PATH="$emulator_libs" "$emulator" -version
help="$(LD_LIBRARY_PATH="$emulator_libs" "$emulator" -help-accel 2>&1)"
grep -Eiq '(^|[[:space:]])off([[:space:][:punct:]]|$)' <<< "$help"
"$adb" start-server
[[ -z "$("$adb" devices | tail -n +2 | sed '/^[[:space:]]*$/d')" ]] || { echo 'BLOCKED: unexpected Android device' >&2; exit 3; }
printf 'no\n' | "$avdmanager" create avd --name mwd_tracking_telephony_alternate --package "$image" --force
config="$ANDROID_AVD_HOME/mwd_tracking_telephony_alternate.avd/config.ini"
test -f "$config"
grep -Eq '^image\.sysdir\.1=(.*/)?system-images/android-35/google_apis/x86_64/?
# Emulator 37.3.10.0 reports that ordinary -accel off is unsupported unless
# its explicit TCG opt-in is set. Scope it only to the AVD process.
ANDROID_I_WANT_MY_TCG=yes LD_LIBRARY_PATH="$emulator_libs" "$emulator" -avd mwd_tracking_telephony_alternate -port 5554 -accel off -no-metrics -no-window -no-audio \
  -no-boot-anim -no-snapshot -wipe-data -gpu swiftshader_indirect -memory 2048 \
  >"$work/emulator.log" 2>&1 &
pid=$!
started=true
connected=false
deadline=$((SECONDS+300))
while (( SECONDS < deadline )); do
  kill -0 "$pid" 2>/dev/null || { echo 'BLOCKED: TCG emulator exited before ADB connection' >&2; exit 4; }
  if [[ "$(timeout 5 "$adb" -s "$ANDROID_SERIAL" get-state 2>/dev/null || true)" == device ]]; then
    connected=true
    break
  fi
  sleep 3
done
[[ "$connected" == true ]] || { echo 'BLOCKED: TCG AVD did not connect within 5m' >&2; exit 4; }
ready=false
for _ in $(seq 1 90); do
  kill -0 "$pid" 2>/dev/null || { echo 'BLOCKED: software AVD exited' >&2; exit 4; }
  if [[ "$(timeout 10 "$adb" -s "$ANDROID_SERIAL" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" == 1 ]]; then
    ready=true
    break
  fi
  sleep 5
done
[[ "$ready" == true ]] || { echo 'BLOCKED: software AVD boot deadline reached; no APK rebuilt' >&2; exit 4; }
"$adb" -s "$ANDROID_SERIAL" shell input keyevent KEYCODE_WAKEUP
"$adb" -s "$ANDROID_SERIAL" shell wm dismiss-keyguard
echo 'ALTERNATE_TCG_AVD_BOOT_OK: official alternate image booted; no build or installation'
timeout 5m bash "$harness" MWD_TELEPHONY_ALTERNATE_AUTHORIZED
 "$config" || { echo "BLOCKED: alternate image identity mismatch" >&2; exit 3; }
# Emulator 37.3.10.0 reports that ordinary -accel off is unsupported unless
# its explicit TCG opt-in is set. Scope it only to the AVD process.
ANDROID_I_WANT_MY_TCG=yes LD_LIBRARY_PATH="$emulator_libs" "$emulator" -avd mwd_tracking_telephony_alternate -port 5554 -accel off -no-metrics -no-window -no-audio \
  -no-boot-anim -no-snapshot -wipe-data -gpu swiftshader_indirect -memory 2048 \
  >"$work/emulator.log" 2>&1 &
pid=$!
started=true
connected=false
deadline=$((SECONDS+300))
while (( SECONDS < deadline )); do
  kill -0 "$pid" 2>/dev/null || { echo 'BLOCKED: TCG emulator exited before ADB connection' >&2; exit 4; }
  if [[ "$(timeout 5 "$adb" -s "$ANDROID_SERIAL" get-state 2>/dev/null || true)" == device ]]; then
    connected=true
    break
  fi
  sleep 3
done
[[ "$connected" == true ]] || { echo 'BLOCKED: TCG AVD did not connect within 5m' >&2; exit 4; }
ready=false
for _ in $(seq 1 90); do
  kill -0 "$pid" 2>/dev/null || { echo 'BLOCKED: software AVD exited' >&2; exit 4; }
  if [[ "$(timeout 10 "$adb" -s "$ANDROID_SERIAL" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" == 1 ]]; then
    ready=true
    break
  fi
  sleep 5
done
[[ "$ready" == true ]] || { echo 'BLOCKED: software AVD boot deadline reached; no APK rebuilt' >&2; exit 4; }
"$adb" -s "$ANDROID_SERIAL" shell input keyevent KEYCODE_WAKEUP
"$adb" -s "$ANDROID_SERIAL" shell wm dismiss-keyguard
echo 'ALTERNATE_TCG_AVD_BOOT_OK: official alternate image booted; no build or installation'
timeout 5m bash "$harness" MWD_TELEPHONY_ALTERNATE_AUTHORIZED
