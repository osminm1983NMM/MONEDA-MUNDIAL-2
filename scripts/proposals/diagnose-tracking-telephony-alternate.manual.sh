#!/usr/bin/env bash
# Disposable Android infrastructure only. No APK, installation, app UI, financial data or live service call.
set -euo pipefail
[[ $# == 1 && "$1" == MWD_TELEPHONY_ALTERNATE_AUTHORIZED ]] || exit 2
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted && "$(id -u)" != 0 ]] || exit 2
serial="${ANDROID_SERIAL:?}"
[[ "$serial" =~ ^emulator-[0-9]+$ ]] || exit 2
a() { timeout 20 adb -s "$serial" "$@"; }
[[ "$(timeout 20 adb devices | tail -n +2 | awk 'NF {print $1, $2}')" == "$serial device" ]] || { echo 'BLOCKED: device identity mismatch'; exit 3; }
[[ "$(a shell getprop ro.kernel.qemu | tr -d '\r')" == 1 ]] || exit 3
[[ "$(a emu avd name | sed -n '1p' | tr -d '\r')" == mwd_tracking_telephony_alternate ]] || exit 3
[[ "$(a shell getprop sys.boot_completed | tr -d '\r')" == 1 && "$(a shell getprop ro.build.version.sdk | tr -d '\r')" == 35 ]] || exit 3

features="$(a shell pm list features | tr -d '\r')"
grep -Eq '^feature:android\.hardware\.telephony([.=]|$)' <<< "$features" ||
 { echo 'BLOCKED: alternate API 35 image does not advertise telephony; not accepted'; exit 4; }
echo 'ALTERNATE_TELEPHONY_FEATURE_ADVERTISED'
package="$(a shell pm path com.android.phone | tr -d '\r')" ||
 { echo 'BLOCKED: alternate phone package query failed'; exit 4; }
grep -Eq '^package:/[^[:space:]]+\.apk$' <<< "$package" ||
 { echo 'BLOCKED: alternate phone package path unavailable'; exit 4; }
enabled="$(a shell pm list packages -e com.android.phone | tr -d '\r')"
grep -Fxq 'package:com.android.phone' <<< "$enabled" ||
 { echo 'BLOCKED: alternate phone package not demonstrably enabled'; exit 4; }
echo 'ALTERNATE_PHONE_PACKAGE_ENABLED'
# Read-only bounded startup checks; never enable packages, restart services,
# change radio settings, bypass isolation, log user data or install an APK.
for attempt in $(seq 1 12); do
 state="$(a shell service check phone | tr -d '\r')"
 if pids="$(a shell pidof com.android.phone | tr -d '\r')"; then
  [[ "$pids" =~ ^[0-9]+([[:space:]][0-9]+)*$ ]] || { echo 'BLOCKED: ambiguous phone process status'; exit 4; }
  process_state=present
 else
  # An absent process is not an absent telephony feature or permission to bypass it.
  process_state=not_confirmed
 fi
 printf 'attempt %s: %s; phone_process=%s\n' "$attempt" "$state" "$process_state"
 case "$state" in
  'Service phone: found')
    echo 'ALTERNATE_TELEPHONY_SERVICE_READY: infrastructure observation only; APK runtime remains unverified'
    exit 0;;
  'Service phone: not found') if [[ "$attempt" != 12 ]]; then sleep 10; fi;;
  *) echo 'BLOCKED: unknown phone service state'; exit 4;;
 esac
done
echo 'BLOCKED: alternate official image phone service unavailable; no installation authorized'
exit 4
