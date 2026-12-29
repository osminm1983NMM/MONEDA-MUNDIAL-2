#!/usr/bin/env bash
# FUTURE 51-CASE DRAFT: not wired to any workflow; no real money, hosted database or physical device.
# A future workflow must pin all inputs and obtain distinct owner approval after the original 25 pass.
# Must run inside a separately approved disposable Linux network+mount namespace.
# Independent host-isolated strategy: do not run without separate owner approval.
set -euo pipefail
umask 077
[[ $# == 7 && "$1" == MWD_HARDENED_FUTURE_OFFLINE_UI_SUITE_AUTHORIZED ]] || exit 2
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted && "$(id -u)" != 0 ]] || exit 2
: "${ANDROID_HOME:?}" "${ANDROID_AVD_HOME:?}" "${ANDROID_USER_HOME:?}" "${HOME:?}" "${LD_LIBRARY_PATH:?}"
parent_net="$2"; parent_mnt="$3"
apk="$4"; digest="$5"; harness="$6"; launcher="$7"
: "${RUNNER_TEMP:?}"
[[ "$(realpath "$apk")" == "$(realpath "$RUNNER_TEMP")"/mwd-tracking-build.*/internal.apk && -f "$apk" && ! -L "$apk" ]] || exit 2
[[ "$digest" =~ ^[a-f0-9]{64}$ && "$(sha256sum "$apk" | cut -d ' ' -f 1)" == "$digest" ]] || exit 2
test "$(git hash-object --no-filters "$harness")" = a451556d17988f65d62460c8d3a4fa3cdbaa9e14
test "$(git hash-object --no-filters "$launcher")" = 4ede15e4025917aee2ce2356aa7dae4ac7232734
[[ "$(dirname "$(realpath "$harness")")" == "$(dirname "$(realpath "$launcher")")" ]]
adb="$ANDROID_HOME/platform-tools/adb"
emulator="$ANDROID_HOME/emulator/emulator"
export ANDROID_SERIAL=emulator-5554
avd=mwd_host_isolated_runtime
pid=""
started=false
private_confirmed=false
cleanup(){
  rc=$?
  trap - EXIT
  if [[ "$started" == true ]]; then
    timeout 20s "$adb" -s "$ANDROID_SERIAL" emu kill >/dev/null 2>&1 || true
    kill "$pid" 2>/dev/null || true
    wait "$pid" 2>/dev/null || true
  fi
  if [[ "$private_confirmed" == true ]]; then timeout 15s "$adb" kill-server >/dev/null 2>&1 || true; fi
  if [[ "$rc" != 0 && -f "$HOME/emulator.log" ]]; then tail -n 25 "$HOME/emulator.log"; fi
  exit "$rc"
}
trap cleanup EXIT
check_namespace(){
  [[ "$(readlink /proc/self/ns/net)" != "$parent_net" && "$(readlink /proc/self/ns/mnt)" != "$parent_mnt" ]]
  [[ "$(findmnt -n -o PROPAGATION --target /)" == private ]]
  grep -Eq '^NoNewPrivs:[[:space:]]+1$' /proc/self/status
  for field in CapInh CapPrm CapEff CapBnd CapAmb; do
    grep -Eq "^${field}:[[:space:]]+0+$" /proc/self/status
  done
  mapfile -t interfaces < <(awk -F: 'NR>2 {gsub(/[[:space:]]/,"",$1); print $1}' /proc/net/dev)
  [[ "${#interfaces[@]}" == 1 && "${interfaces[0]}" == lo ]]
  mapfile -t sysif < <(ls -1 /sys/class/net)
  [[ "${#sysif[@]}" == 1 && "${sysif[0]}" == lo ]]
  awk 'NR>1 && $1!="lo"{exit 1}' /proc/net/route
  awk 'NF && $NF!="lo"{exit 1}' /proc/net/ipv6_route
  # $$ expands to the runner shell PID. /proc/$/fd was a literal invalid path.
  local fd dest
  [[ -d "/proc/$$/fd" ]] || { echo "BLOCKED: process descriptor directory absent" >&2; exit 3; }
  [[ -L "/proc/$$/fd/0" && -L "/proc/$$/fd/1" && -L "/proc/$$/fd/2" ]] || { echo "BLOCKED: standard descriptors absent" >&2; exit 3; }
  for fd in "/proc/$$/fd/"*; do
    [[ -L "$fd" ]] || continue
    if ! dest="$(readlink -- "$fd")"; then
      [[ ! -L "$fd" ]] || { echo "BLOCKED: unreadable process descriptor" >&2; exit 3; }
      continue
    fi
    [[ "$dest" != socket:* ]] || { echo "BLOCKED: inherited process socket" >&2; exit 3; }
  done
  echo 'HOST_NAMESPACE_PREFLIGHT_OK: loopback only, no external routes, no capabilities or inherited sockets'
}
same_namespace(){
  [[ "$1" =~ ^[0-9]+$ && "$(readlink "/proc/$1/ns/net")" == "$(readlink /proc/self/ns/net)" ]]
  [[ "$(readlink "/proc/$1/ns/mnt")" == "$(readlink /proc/self/ns/mnt)" ]]
}
check_namespace
# Repeat the successful mount-only proof before starting any ADB or emulator process.
MWD_PARENT_NET="$parent_net" MWD_PARENT_MNT="$parent_mnt" python3 -I -B -c 'import runpy,sys; runpy.run_path(sys.argv[1])["verify_host_network"](require_processes=False)' "$harness"
echo 'PRIVATE_MOUNT_PROOF_BEFORE_ADB_OK'
private_confirmed=true
test -x "$adb" && test -x "$emulator"
grep -Eq '^image\.sysdir\.1=(.*/)?system-images/android-35/google_apis/x86_64/?$' "$ANDROID_AVD_HOME/$avd.avd/config.ini"
"$adb" start-server
[[ -z "$("$adb" devices | tail -n +2 | sed '/^[[:space:]]*$/d')" ]]
# Check actual loopback ADB daemon listener and owner namespace before boot.
listeners="$(ss -H -ltnp 'sport = :5037')"
[[ "$(wc -l <<<"$listeners")" == 1 && "$listeners" == *'127.0.0.1:5037'* ]]
adbpid="$(sed -n 's/.*pid=\([0-9][0-9]*\).*/\1/p' <<<"$listeners")"
same_namespace "$adbpid"
ANDROID_I_WANT_MY_TCG=yes "$emulator" -avd "$avd" -port 5554 -accel off -no-metrics -no-window -no-audio \
  -no-boot-anim -no-snapshot -wipe-data -gpu swiftshader_indirect -memory 2048 >"$HOME/emulator.log" 2>&1 &
pid=$!; started=true
# The former poll count ended after ~12 minutes on run 51990992771.
# Use bounded elapsed time rather than retry counts. No relaxation of isolation.
connected=false
connect_start=$SECONDS
connect_deadline=$((connect_start+360))
while (( SECONDS < connect_deadline )); do
  kill -0 "$pid" 2>/dev/null || { echo 'BLOCKED: emulator exited inside network namespace' >&2; exit 4; }
  if [[ "$(timeout 5s "$adb" -s "$ANDROID_SERIAL" get-state 2>/dev/null || true)" == device ]]; then connected=true; break; fi
  sleep 3
done
[[ "$connected" == true ]] || { echo 'BLOCKED: private AVD did not connect within six minutes' >&2; exit 4; }
echo "ADB_DEVICE_CONNECTED: elapsed=$((SECONDS-connect_start))s"
ready=false
boot_start=$SECONDS
boot_deadline=$((boot_start+1200))
next_report=$boot_start
while (( SECONDS < boot_deadline )); do
  kill -0 "$pid" 2>/dev/null || { echo 'BLOCKED: emulator exited before boot' >&2; exit 4; }
  # A timed-out transient ADB command is not evidence of boot.
  if boot_property="$(timeout 10s "$adb" -s "$ANDROID_SERIAL" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" && [[ "$boot_property" == 1 ]]; then
    ready=true; break
  fi
  if (( SECONDS >= next_report )); then
    same_namespace "$pid"
    same_namespace "$adbpid"
    check_namespace
    echo "PRIVATE_AVD_WAITING_FOR_BOOT: elapsed=$((SECONDS-boot_start))s"
    next_report=$((SECONDS+60))
  fi
  sleep 5
done
[[ "$ready" == true ]] || { echo 'BLOCKED: private namespace AVD boot timeout (20 minutes); no APK installation' >&2; exit 4; }
echo "PRIVATE_AVD_BOOT_COMPLETED: elapsed=$((SECONDS-boot_start))s"
[[ "$("$adb" devices | tail -n +2 | sed '/^[[:space:]]*$/d')" == $'emulator-5554\tdevice' ]]
[[ "$("$adb" -s "$ANDROID_SERIAL" shell getprop ro.kernel.qemu | tr -d '\r')" == 1 ]]
[[ "$("$adb" -s "$ANDROID_SERIAL" shell getprop ro.build.version.sdk | tr -d '\r')" == 35 ]]
[[ "$("$adb" -s "$ANDROID_SERIAL" emu avd name | head -n 1 | tr -d '\r')" == "$avd" ]]
# Verify emulator process and its visible descendants remain in the same namespaces.
same_namespace "$pid"
same_namespace "$adbpid"
walk_children(){
  local p="$1" child
  same_namespace "$p"
  while read -r child; do [[ -n "$child" ]] && walk_children "$child"; done < <(ps -o pid= --ppid "$p")
}
walk_children "$pid"
walk_children "$adbpid"
check_namespace
echo 'HOST_ISOLATED_RUNTIME_AVD_BOOT_OK: API35 emulator and ADB inside verified private namespaces'
export MWD_PARENT_NET="$parent_net" MWD_PARENT_MNT="$parent_mnt" MWD_EMULATOR_PID="$pid" MWD_ADB_PID="$adbpid"
# The clean namespace starts with a system-only PATH. Use only this SDK adb for Python.
export PATH="$ANDROID_HOME/platform-tools:$PATH"
test "$(realpath "$(command -v adb)")" = "$(realpath "$adb")"
to_check="$(timeout 15s "$adb" -s "$ANDROID_SERIAL" shell pm list packages -3)"
[[ "$to_check" != *com.monedamundial.app.reconcilelab* ]] || { echo "BLOCKED: candidate already installed" >&2; exit 4; }
# The Python harness repeats live host proofs, validates restrictive guest settings and APK hash before install.
# The exact future launcher and mount adapter are pinned; this draft is not authorization.
timeout 80m python3 -I -B "$launcher" MWD_HARDENED_FUTURE_OFFLINE_UI_SUITE_AUTHORIZED "$apk" "$digest"
walk_children "$pid"
walk_children "$adbpid"
check_namespace
[[ -z "$("$adb" -s "$ANDROID_SERIAL" shell pm list packages -3 | grep -F com.monedamundial.app.reconcilelab || true)" ]]
echo 'FUTURE_HOST_ISOLATED_RUNTIME_COMPLETE: temporary package removed, host isolation reverified'
