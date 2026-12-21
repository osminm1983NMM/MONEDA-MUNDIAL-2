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
bash "$here/verify-reconcilelab-apk-v2.manual.sh" MWD_ANDROID_BINARY_REVIEW_AUTHORIZED "$apk" "$digest" "$cert" "$tools"
a=(adb -s "$serial")
test "$("${a[@]}" shell getprop ro.kernel.qemu | tr -d '\r')" = 1
test "$("${a[@]}" shell getprop sys.boot_completed | tr -d '\r')" = 1
# Refuse to overwrite any installed candidate.
test -z "$("${a[@]}" shell pm path "$pkg" | tr -d '\r')"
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
    if python3 - "$stage/ui.xml" "$pkg" <<'PY'
import sys,xml.etree.ElementTree as ET
root=ET.parse(sys.argv[1]).getroot()
nodes=[n for n in root.iter('node') if n.get('package')==sys.argv[2]]
texts={n.get('text','') for n in nodes}
assert 'MONEDA MUNDIAL' in texts
assert 'CONEXIÓN DESACTIVADA' in texts
assert any('No se ejecutarán operaciones financieras.' in t for t in texts)
PY
    then found=1; break; fi
  fi
  sleep 2
done
test "$found" = 1
test -n "$("${a[@]}" shell pidof "$pkg" | tr -d '\r')"
"${a[@]}" shell am force-stop "$pkg"
"${a[@]}" shell rm -f /data/local/tmp/mwd-candidate-smoke.xml
printf 'PASS: offline launch and blocked-connection screen for APK SHA-256 %s\n' "$digest"
echo 'This is a smoke check, not complete emulator acceptance or physical Samsung validation.'
