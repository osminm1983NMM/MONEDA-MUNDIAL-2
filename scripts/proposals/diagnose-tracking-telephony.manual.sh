#!/usr/bin/env bash
# Draft only. No workflow invocation, installation, or network changes.
set -euo pipefail
[[ "${1:-}" == MWD_TELEPHONY_DIAGNOSTIC_AUTHORIZED ]] || exit 2
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted ]] || exit 2
serial="${ANDROID_SERIAL:?}"
[[ "$serial" =~ ^emulator-[0-9]+$ ]] || exit 2
a() { timeout 20 adb -s "$serial" "$@"; }
[[ "$(timeout 20 adb devices | tail -n +2 | awk 'NF {print $1, $2}')" == "$serial device" ]] || exit 3
[[ "$(a shell getprop ro.kernel.qemu)" == 1 ]] || exit 3
[[ "$(a emu avd name | head -n 1)" == mwd_tracking_disposable ]] || exit 3
[[ "$(a shell getprop sys.boot_completed)" == 1 ]] || exit 3
echo 'Android API:'
a shell getprop ro.build.version.sdk
echo 'Advertised telephony features:'
features="$(a shell pm list features)"
grep -E '^feature:android\.hardware\.telephony([.=]|$)' <<< "$features" || true
echo 'Telephony package availability:'
a shell pm path com.android.phone || echo "Phone package query failed"
echo 'Phone service availability:'
for attempt in 1 2 3 4 5 6; do
  state="$(a shell service check phone)"
  printf '%s: %s\n' "$attempt" "$state"
  case "$state" in
    'Service phone: found') exit 0 ;;
    'Service phone: not found') sleep 10 ;;
    *) exit 4 ;;
  esac
done
echo 'BLOCKED: phone service unavailable; no installation authorized'
exit 4
