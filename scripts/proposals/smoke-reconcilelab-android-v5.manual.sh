#!/usr/bin/env bash
# Manual smoke check for an already booted, NEW disposable emulator only.
# Never use a physical phone or an existing emulator containing user data.
set -Eeuo pipefail
trap 'rc=$?; printf "REJECT: smoke script line %s (exit %s)\n" "$LINENO" "$rc" >&2; exit "$rc"' ERR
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
# Normalize CRLF from adb without deleting literal letter r.
read_adb() { "${a[@]}" shell "$@" | tr -d '\r'; }
require_value() {
  local label="$1" expected="$2" actual="$3"
  printf 'CHECK %s: expected=%q observed=%q\n' "$label" "$expected" "$actual"
  if [[ "$actual" != "$expected" ]]; then
    echo "REJECT: $label" >&2
    exit 1
  fi
}
require_value emulator_identity 1 "$(read_adb getprop ro.kernel.qemu)"
require_value boot_completed 1 "$(read_adb getprop sys.boot_completed)"
# Never overwrite an existing package. Check complete package listing.
installed="$(read_adb pm list packages)"
require_value package_absent '' "$(printf '%s\n' "$installed" | grep -Fx "package:$pkg" || true)"
verify_offline() {
  stable=0
  for i in {1..30}; do
    air="$(read_adb settings get global airplane_mode_on)"
    wifi="$(read_adb settings get global wifi_on)"
    data="$(read_adb settings get global mobile_data)"
    connectivity="$(read_adb dumpsys connectivity)"
    default="$(printf '%s\n' "$connectivity" | grep -E '^[[:space:]]*Active default network:' || true)"
    echo "OFFLINE poll=$i airplane=$air wifi=$wifi mobile_data=$data default=$default"
    if [[ "$air" = 1 && "$wifi" = 0 && "$data" = 0 ]] && [[ "$default" =~ ^[[:space:]]*Active[[:space:]]default[[:space:]]network:[[:space:]]none$ ]]; then
      stable=$((stable+1))
      [[ "$stable" = 3 ]] && break
    else
      stable=0
    fi
    sleep 2
  done
  settings="$(read_adb settings list global)"
  printf '%s\n' "$settings" | grep -E '^mobile_data[0-9]*=' || true
  if grep -Eq '^mobile_data[0-9]*=[^0]' <<< "$settings"; then
    echo 'REJECT: another mobile data preference is not zero'; exit 1
  fi
  test "$stable" = 3 || { echo 'REJECT: settings or network state did not converge'; exit 1; }
  
  echo 'PASS: three consecutive offline settings and no active default network checks'
}
# Use Android's ACTS cellular test setup pattern: configure the
# global preference AND request the telephony service disable data.
# The preference alone never qualifies as proof of disconnection.
echo "INITIAL mobile_data=$(read_adb settings get global mobile_data)"
"${a[@]}" shell settings put global mobile_data 0
"${a[@]}" shell svc data disable
"${a[@]}" shell cmd connectivity airplane-mode enable
"${a[@]}" shell svc wifi disable
"${a[@]}" shell svc data disable
verify_offline
echo 'PASS: disposable emulator identity, boot, package absence and offline settings'
"${a[@]}" install "$apk"
# Resolve the installed launcher rather than relying on an implicit intent.
# Require exactly one explicit component in the independently verified package.
resolve_rc=0
"${a[@]}" shell cmd package resolve-activity --brief --user 0 -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -p "$pkg" > "$stage/resolve" 2>&1 || resolve_rc=$?
cat "$stage/resolve"
test "$resolve_rc" = 0
component="$(tr -d '\r' < "$stage/resolve" | python3 -c 'import re,sys; pkg=sys.argv[1]; lines=sys.stdin.read().splitlines(); matches=[x.strip() for x in lines if re.fullmatch(re.escape(pkg)+r"/[A-Za-z0-9_.$]+",x.strip())]; assert len(matches)==1,"Expected exactly one launcher in verified package"; print(matches[0])' "$pkg")"
echo "CHECK launcher_component=$component"
# Wake the fresh emulator, dismiss non-secure lock screen; never unlock a phone.
"${a[@]}" shell input keyevent KEYCODE_WAKEUP
"${a[@]}" shell wm dismiss-keyguard
launch_rc=0
"${a[@]}" shell am start -W --user 0 -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n "$component" > "$stage/launch" 2>&1 || launch_rc=$?
cat "$stage/launch"
echo "CHECK launch_exit_code=$launch_rc"
if [[ "$launch_rc" != 0 ]] || ! grep -Fxq 'Status: ok' <(tr -d '\r' < "$stage/launch"); then
  echo 'REJECT: explicit activity launch did not report success' >&2
  "${a[@]}" shell dumpsys activity activities | grep -F "$pkg" | tail -20 || true
  "${a[@]}" logcat -d -b crash -t 100 || true
  exit 1
fi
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
if [[ "$found" != 1 ]]; then
  echo "REJECT: expected offline screen not observed" >&2
  "${a[@]}" shell dumpsys activity activities | grep -F "$pkg" | tail -20 || true
  "${a[@]}" logcat -d -b crash -t 100 || true
  exit 1
fi
test -n "$("${a[@]}" shell pidof "$pkg" | tr -d '\r')"
verify_offline
"${a[@]}" shell am force-stop "$pkg"
"${a[@]}" shell rm -f /data/local/tmp/mwd-candidate-smoke.xml
printf 'PASS: offline launch and blocked-connection screen for APK SHA-256 %s\n' "$digest"
echo 'This is a smoke check, not complete emulator acceptance or physical Samsung validation.'
