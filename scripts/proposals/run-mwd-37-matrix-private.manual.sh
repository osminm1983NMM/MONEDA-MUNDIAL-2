#!/usr/bin/env bash
# Only invoked after owner-approved checkout and disposable private namespace provisioning.
set -euo pipefail
umask 077
[[ $# == 7 && "$1" == MWD_37_SYNTHETIC_AUTHORIZED ]] || exit 2
parent_net="$2"; parent_mnt="$3"; control="$4"; node="$5"; entry="$6"; count="$7"
[[ "$(id -u)" != 0 && -n "${HOME:-}" && -x "$node" && "$node" == /* ]] || exit 2
[[ "$control" == /* && -d "$control" && "$(pwd -P)" == "$(git rev-parse --show-toplevel)" ]] || exit 2
[[ -z "$(git remote)" && -z "$(git status --porcelain --untracked-files=all)" ]] || exit 2
[[ "$(readlink /proc/self/ns/net)" != "$parent_net" && "$(readlink /proc/self/ns/mnt)" != "$parent_mnt" ]] || exit 2
case "$entry:$count" in
 scripts/proposals/run-six-pillar-local-checks.manual.cjs:18|scripts/proposals/check-mwd-tracking-scenario-accounting.manual.cjs:10|scripts/proposals/check-mwd-digital-asset-stress-overview.manual.cjs:9) ;;
 *) exit 2 ;;
esac
test "$(git -C "$control" hash-object --no-filters "$control/scripts/proposals/diagnose-mwd-isolation-views.manual.py")" = a1098a84a877b7dbb017244b0b896f0a268284b7
test "$(git -C "$control" hash-object --no-filters "$control/scripts/proposals/mwd-verify-private-sysfs.manual.py")" = 6477f994bd8007ae8230d94ce570bbc96cb1afd2
# Prior independently pinned read-only gate checks fresh private sysfs and /dev,
# capabilities, no inherited descriptors, namespace identity and loopback only.
env -i PATH=/usr/sbin:/usr/bin:/bin HOME="$HOME" LC_ALL=C.UTF-8 \
 /usr/bin/python3 -I -B "$control/scripts/proposals/mwd-verify-private-sysfs.manual.py" MWD_PRIVATE_SYSFS_PREFLIGHT_AUTHORIZED \
 --parent-netns "$parent_net" --parent-mountns "$parent_mnt" --confirm-disposable-host
[[ "$("$node" --version)" == v22.14.0 ]] || exit 2
log="$(mktemp "$HOME/mwd-37.XXXXXXXX")"
trap 'rm -f -- "$log"' EXIT
if [[ "$count" == 18 ]]; then
 env -i PATH=/usr/bin:/bin HOME="$HOME" LC_ALL=C.UTF-8 \
  /usr/bin/timeout 120s "$node" --experimental-vm-modules "$entry" MWD_SIX_PILLAR_LOCAL_CHECKS_AUTHORIZED >"$log" 2>&1 || { cat "$log"; exit 1; }
 cat "$log"
 grep -Fxq '{"mode":"DEMO","sourcePins":17,"cases":18,"passed":18,"failed":0,"androidRuntimeVerified":false,"hostedDatabaseVerified":false,"realMoneyAuthorized":false}' "$log"
else
 env -i PATH=/usr/bin:/bin HOME="$HOME" LC_ALL=C.UTF-8 \
  /usr/bin/timeout 90s "$node" --test --test-reporter=tap "$entry" >"$log" 2>&1 || { cat "$log"; exit 1; }
 cat "$log"
 for line in "# tests $count" "# pass $count" '# fail 0' '# cancelled 0' '# skipped 0' '# todo 0'; do grep -Fxq "$line" "$log"; done
fi
[[ -z "$(git status --porcelain --untracked-files=all)" ]] || exit 2
echo "PASS: $count isolated synthetic checks, no APK, hosted database or real money."
