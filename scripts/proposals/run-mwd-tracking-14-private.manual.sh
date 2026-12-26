#!/usr/bin/env bash
# Manual synthetic validation runner. Must already be nonroot inside an
# administrator-approved private network + mount namespace. This script never
# creates a namespace, mounts a filesystem, installs packages or builds an APK.
set -euo pipefail
umask 077
[[ $# == 4 && "$1" == MWD_TRACKING_14_PRIVATE_AUTHORIZED ]] || exit 2
parent_net="$2"; parent_mnt="$3"; node="$4"
[[ "$(id -u)" != 0 && -n "${HOME:-}" && -x "$node" && "$node" == /* ]] || exit 2
[[ "$(pwd -P)" == "$(git rev-parse --show-toplevel)" ]] || exit 2
[[ -z "$(git status --porcelain --untracked-files=all)" ]] || exit 2
[[ "$(readlink /proc/self/ns/net)" != "$parent_net" && "$(readlink /proc/self/ns/mnt)" != "$parent_mnt" ]] || exit 2
src=scripts/proposals
# Use the unchanged pinned diagnostic after the additional private-mount
# prerequisites. Failure here means zero financial tests are started.
env -i PATH=/usr/sbin:/usr/bin:/bin HOME="$HOME" LC_ALL=C.UTF-8 \
 /usr/bin/python3 -I -B "$src/mwd-verify-private-sysfs.manual.py" MWD_PRIVATE_SYSFS_PREFLIGHT_AUTHORIZED \
 --parent-netns "$parent_net" --parent-mountns "$parent_mnt" --confirm-disposable-host
[[ "$("$node" --version)" == v22.14.0 ]] || exit 2
env -i PATH=/usr/bin:/bin HOME="$HOME" LC_ALL=C.UTF-8 \
 "$node" "$src/mwd-tracking-offline-source-gate.manual.cjs" MWD_TRACKING_SOURCE_GATE_AUTHORIZED
log="$(mktemp "$HOME/tracking-14.XXXXXXXX")"
trap 'rm -f -- "$log"' EXIT
# One isolated pass; no automatic retries.
env -i PATH=/usr/bin:/bin HOME="$HOME" LC_ALL=C.UTF-8 \
 /usr/bin/timeout 90s "$node" --test --test-reporter=tap \
 "$src/check-mwd-tracking-decimal-receipts-assets.manual.cjs" > "$log" 2>&1 || { cat "$log"; exit 1; }
cat "$log"
for line in '# tests 14' '# pass 14' '# fail 0' '# cancelled 0' '# skipped 0' '# todo 0'; do
 grep -Fxq "$line" "$log"
done
[[ -z "$(git status --porcelain --untracked-files=all)" ]] || exit 2
echo 'PASS: 14 isolated synthetic tracking cases. No APK, hosted application, real money or Android runtime validation.'
