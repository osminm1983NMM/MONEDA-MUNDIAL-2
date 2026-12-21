#!/usr/bin/env bash
# Manual smoke check for an already booted, NEW disposable emulator only.
# Never use a physical phone or an existing emulator containing user data.
set -euo pipefail
if [[ $# != 6 || "$1" != MWD_ANDROID_EMULATOR_AUTHORIZED ]]; then
  echo 'Usage: script AUTHORIZATION emulator-PORT apk expected_sha256 expected_cert_sha256 build_tools_dir' >&2
  exit 64
fi
serial="$2"; apk="$3"; digest="$4"; cert="$5"; tools="$6"
[[ "$serial" =~ ^emulator-[0-9]+$ ]]
pkg=com.monedamundial.app.reconcilelab
here="$(cd "$(dirname "$0")" && pwd)"
stage="$(mktemp -d)"
trap 'rm -rf -- "$stage"' EXIT
cp -- "$apk" "$stage/candidate.apk"
chmod 400 "$stage/candidate.apk"
apk="$stage/candidate.apk"
bash "$here/verify-reconcilelab-apk.manual.sh" MWD_ANDROID_BINARY_REVIEW_AUTHORIZED "$apk" "$digest" "$cert" "$tools"
a=(adb -s "$serial")
test "$("${a[@]}" shell getprop ro.kernel.qemu | tr -d '\r')" = 1
test "$("${a[@]}" shell getprop sys.boot_completed | tr -d '\r')" = 1
# Refuse to overwrite any installed candidate; an ADB failure is not absence.
# Inspect all packages known to the current user, including uninstalled records.
current_user="$("${a[@]}" shell am get-current-user | tr -d '\r')"
test "$current_user" = 0
packages="$("${a[@]}" shell pm list packages -u --user 0 | tr -d '\r')"
grep -Fxq 'package:android' <<< "$packages"
if grep -Fxq "package:$pkg" <<< "$packages"; then
  echo 'REJECT: candidate package already known to emulator' >&2
  exit 1
fi
"${a[@]}" shell cmd connectivity airplane-mode enable
"${a[@]}" shell svc wifi disable
"${a[@]}" shell svc data disable
test "$("${a[@]}" shell settings get global airplane_mode_on | tr -d '\r')" = 1
test "$("${a[@]}" shell settings get global wifi_on | tr -d '\r')" = 0
test "$("${a[@]}" shell settings get global mobile_data | tr -d '\r')" = 0
"${a[@]}" install "$apk"
"${a[@]}" shell am start -W -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -p "$pkg" > "$stage/launch"
grep -Fxq 'Status: ok' <(tr -d '\r' < "$stage/launch")
found=0
for attempt in {1..12}; do
  if "${a[@]}" shell uiautomator dump /data/local/tmp/mwd-candidate-smoke.xml >/dev/null &&
     "${a[@]}" pull /data/local/tmp/mwd-candidate-smoke.xml "$stage/ui.xml" >/dev/null; then
    if python3 -I - "$stage/ui.xml" "$pkg" <<'PY'
import sys,xml.etree.ElementTree as ET
root=ET.parse(sys.argv[1]).getroot()
nodes=[n for n in root.iter('node') if n.get('package')==sys.argv[2]]
texts={n.get('text','') for n in nodes}
required = ('MONEDA MUNDIAL', 'CONEXIÓN DESACTIVADA')
if not all(t in texts for t in required) or not any('No se ejecutarán operaciones financieras.' in t for t in texts):
    raise SystemExit('REJECT: expected offline safety screen not found')
PY
    then found=1; break; fi
  fi
  sleep 2
done
test "$found" = 1
pid="$("${a[@]}" shell pidof "$pkg" | tr -d '\r')"
test -n "$pid"
# Recheck offline settings after startup; a changed setting fails acceptance.
test "$("${a[@]}" shell settings get global airplane_mode_on | tr -d '\r')" = 1
test "$("${a[@]}" shell settings get global wifi_on | tr -d '\r')" = 0
test "$("${a[@]}" shell settings get global mobile_data | tr -d '\r')" = 0
"${a[@]}" shell am force-stop "$pkg"
"${a[@]}" shell rm -f /data/local/tmp/mwd-candidate-smoke.xml
printf 'PASS: offline launch and blocked-connection screen for APK SHA-256 %s\n' "$digest"
echo 'This is a smoke check, not complete emulator acceptance or physical Samsung validation.'
