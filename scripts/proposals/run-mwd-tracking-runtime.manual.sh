#!/usr/bin/env bash
# DRAFT only. Do not invoke until separate runtime authorization and review.
# This starts a disposable hosted-runner AVD, never a physical phone.
set -euo pipefail
umask 077
[[ $# == 4 && "$1" == MWD_TRACKING_RUNTIME_AUTHORIZED ]] || exit 2
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted ]] || exit 2
: "${RUNNER_TEMP:?}" "${ANDROID_HOME:?}"
apk="$(realpath "$2")"
hash="$3"
harness="$(realpath "$4")"
[[ "$apk" == "$(realpath "$RUNNER_TEMP")"/mwd-tracking-build.*/internal.apk && -s "$apk" ]] || exit 2
[[ "$hash" =~ ^[0-9a-f]{64}$ && -f "$harness" && "$(basename "$harness")" == mwd-tracking-runtime-acceptance.manual.py ]] || exit 2
printf '%s  %s\n' "$hash" "$apk" | sha256sum --check --strict -
sdkmanager="$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager"
avdmanager="$ANDROID_HOME/cmdline-tools/latest/bin/avdmanager"
emulator="$ANDROID_HOME/emulator/emulator"
adb="$ANDROID_HOME/platform-tools/adb"
export PATH="$ANDROID_HOME/platform-tools:$PATH"

# No sudo/chmod, group change, host configuration or unbounded software fallback.
# If KVM is unavailable, report the blocker and stop before the APK is installed.
[[ -c /dev/kvm && -r /dev/kvm && -w /dev/kvm && -x "$emulator" ]] || {
  echo "BLOCKED: hosted runner lacks usable KVM or emulator binary" >&2; exit 3;
}
"$emulator" -accel-check
[[ -x "$sdkmanager" && -x "$avdmanager" && -x "$adb" ]] || exit 3
"$adb" start-server
[[ -z "$("$adb" devices | tail -n +2 | sed '/^[[:space:]]*$/d')" ]] || {
  echo "BLOCKED: unexpected attached Android device" >&2; exit 3;
}

work="$(mktemp -d "$RUNNER_TEMP/mwd-tracking-avd.XXXXXXXX")"
export ANDROID_AVD_HOME="$work/avds"
export ANDROID_USER_HOME="$work/android-user"
export ANDROID_SERIAL=emulator-5554
mkdir -p "$ANDROID_AVD_HOME" "$ANDROID_USER_HOME"
pid=""
cleanup() {
  status=$?
  trap - EXIT
  if [[ -n "$pid" ]]; then
    "$adb" -s "$ANDROID_SERIAL" emu kill >/dev/null 2>&1 || true
    kill "$pid" 2>/dev/null || true
    wait "$pid" 2>/dev/null || true
  fi
  rm -rf -- "$work"
  exit "$status"
}
trap cleanup EXIT
image='system-images;android-35;default;x86_64'
# SDK download only on the disposable runner; uses the runner's existing accepted licenses.
# No credentials, production endpoint or Play-store login.
"$sdkmanager" --install "$image"
printf 'no\n' | "$avdmanager" create avd --name mwd_tracking_disposable --package "$image" --force
"$emulator" -avd mwd_tracking_disposable -port 5554 -accel on -no-window -no-audio \
  -no-boot-anim -no-snapshot -wipe-data -gpu swiftshader_indirect \
  -memory 2048 >"$work/emulator.log" 2>&1 &
pid=$!
timeout 180 "$adb" -s "$ANDROID_SERIAL" wait-for-device
ready=false
for _ in $(seq 1 90); do
  kill -0 "$pid" 2>/dev/null || { echo "BLOCKED: emulator exited" >&2; exit 4; }
  if [[ "$(timeout 10 "$adb" -s "$ANDROID_SERIAL" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" == 1 ]]; then
    ready=true
    break
  fi
  sleep 5
done
[[ "$ready" == true ]] || { echo "BLOCKED: boot deadline reached" >&2; exit 4; }
"$adb" -s "$ANDROID_SERIAL" shell input keyevent KEYCODE_WAKEUP
"$adb" -s "$ANDROID_SERIAL" shell wm dismiss-keyguard
timeout 20m python3 -I -B "$harness" MWD_TRACKING_RUNTIME_AUTHORIZED "$apk" "$hash"
echo "Runtime acceptance finished on the temporary AVD; no publication or physical device."
