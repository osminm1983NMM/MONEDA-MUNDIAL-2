#!/usr/bin/env bash
# Draft, not executed. Compare ordinary runner credentials with prior isolated
# diagnostic. No device open, chmod, group changes, package install or ADB.
set -euo pipefail
[[ $# == 1 && "$1" == MWD_KVM_CONTEXT_COMPARE_AUTHORIZED ]] || exit 2
[[ "$(id -u)" != 0 && "$(uname -s)" == Linux ]] || exit 2
: "${RUNNER_TEMP:?}"
umask 077
work="$(mktemp -d "$RUNNER_TEMP/mwd-kvm-context.XXXXXXXX")"
trap 'rm -rf "$work"' EXIT
probe="$work/probe.py"
cat > "$probe" <<'PY'
import json, os, stat
if os.geteuid() == 0:
    raise SystemExit("BLOCKED: root probe")
try:
    st = os.stat("/dev/kvm")
    device = stat.S_ISCHR(st.st_mode)
    result = {"device": device, "device_group_active": st.st_gid in {os.getegid(), *os.getgroups()},
              "read_write": device and os.access("/dev/kvm", os.R_OK | os.W_OK),
              "mode": oct(stat.S_IMODE(st.st_mode)), "device_id": st.st_rdev,
              "uid": os.geteuid(), "gid": os.getegid()}
except FileNotFoundError:
    result = {"device": False, "device_group_active": False, "read_write": False,
              "mode": None, "device_id": None, "uid": os.geteuid(), "gid": os.getegid()}
print(json.dumps(result, sort_keys=True))
PY
env -i PATH=/usr/bin:/bin HOME="$work" LC_ALL=C python3 -I -B "$probe" > "$work/ordinary.json"
sudo unshare --net -- setpriv --reuid "$(id -u)" --regid "$(id -g)" --clear-groups --no-new-privs env -i PATH=/usr/bin:/bin HOME="$work" LC_ALL=C /bin/bash -euc '
  test "$(id -u)" != 0
  test "$(ip -o link show | wc -l)" -eq 1
  test -z "$(ip -4 route show table all)"
  test -z "$(ip -6 route show table all)"
  python3 -I -B "$1"
' _ "$probe" > "$work/isolated.json"
python3 -I -B - "$work/ordinary.json" "$work/isolated.json" <<'PY'
import json, sys
with open(sys.argv[1]) as f: ordinary = json.load(f)
with open(sys.argv[2]) as f: isolated = json.load(f)
for key in ("uid", "gid", "device", "device_id", "mode"):
    if ordinary[key] != isolated[key]:
        raise SystemExit("INCONCLUSIVE: credentials or device changed")
print("Ordinary runner:", json.dumps(ordinary, sort_keys=True))
print("Isolated runner:", json.dumps(isolated, sort_keys=True))
if ordinary["read_write"] and not isolated["read_write"]:
    print("RESULT: credential isolation changes KVM access; provider review required before emulator execution.")
elif ordinary["read_write"] and isolated["read_write"]:
    print("RESULT: both contexts report access; actual acceleration remains unverified.")
elif not ordinary["read_write"] and isolated["read_write"]:
    raise SystemExit("INCONCLUSIVE: unexpected access difference")
else:
    print("RESULT: neither context reports access; provider or host review required.")
print("Read-only access comparison only. No emulator boot, package provisioning or permission modification.")
PY
