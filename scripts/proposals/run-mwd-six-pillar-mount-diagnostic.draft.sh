#!/usr/bin/env bash
# DRAFT diagnostic only. No SDK download, AVD, ADB, APK, install, financial or UI test.
# Requires distinct owner approval; transient namespaces only on disposable hosted runner.
set -euo pipefail
umask 077
[[ $# == 1 && "$1" == MWD_SIX_PILLAR_MOUNT_DIAGNOSTIC_AUTHORIZED ]] || exit 2
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted && "$(id -u)" != 0 ]] || exit 2
: "${RUNNER_TEMP:?}" "${GITHUB_WORKSPACE:?}" "${GITHUB_SHA:?}" "${GITHUB_REF:?}"
[[ "$GITHUB_REF" == refs/heads/draft/six-pillar-mount-proof-20261227 ]] || exit 2
test "$(git -C "$GITHUB_WORKSPACE" rev-parse HEAD)" = "$GITHUB_SHA"
test -z "$(git -C "$GITHUB_WORKSPACE" status --porcelain --untracked-files=all)"
harness="$(realpath "$GITHUB_WORKSPACE/scripts/proposals/mwd-six-pillar-host-runtime-mount-proof.draft.py")"
[[ "$harness" == "$(realpath "$GITHUB_WORKSPACE")"/scripts/proposals/mwd-six-pillar-host-runtime-mount-proof.draft.py ]]
test "$(git -C "$GITHUB_WORKSPACE" hash-object --no-filters "$harness")" = bc25407a7db4cf70f5e6f2891d00cd622aa61f00
git -C "$GITHUB_WORKSPACE" show "$GITHUB_SHA:docs/authorizations/mwd-six-pillar-mount-diagnostic-20261227.txt" | cmp - <(printf '%s\n' MWD_SIX_PILLAR_MOUNT_DIAGNOSTIC_AUTHORIZED bc25407a7db4cf70f5e6f2891d00cd622aa61f00 52122788221 161171324105)
work="$(mktemp -d "$RUNNER_TEMP/mwd-mount-proof.XXXXXXXX")"
trap 'rm -rf -- "$work"' EXIT
mkdir "$work/home"
parent_net="$(readlink /proc/self/ns/net)"
parent_mnt="$(readlink /proc/self/ns/mnt)"
# Same setup and mount options as the failed authorized runtime, without starting Android.
timeout 5m sudo -n /usr/bin/unshare --net --mount --propagation private -- \
 /usr/bin/bash --noprofile --norc -c '
  set -euo pipefail
  [[ $# == 6 && "$1" != 0 ]]
  [[ "$(readlink /proc/self/ns/net)" != "$3" && "$(readlink /proc/self/ns/mnt)" != "$4" ]]
  [[ "$(findmnt -n -o PROPAGATION --target /)" == private ]]
  /usr/bin/mount -t sysfs -o ro,nosuid,nodev,noexec sysfs /sys
  /usr/bin/mount -t tmpfs -o mode=1777,size=512m,nosuid,nodev,noexec tmpfs /tmp
  /usr/bin/mount -t tmpfs -o mode=0755,size=16m,nosuid,nodev,noexec tmpfs /run
  [[ "$(findmnt -n -o PROPAGATION --target /dev)" == private ]]
  /usr/bin/mount -t tmpfs -o mode=0755,size=8m,nosuid,noexec,dev tmpfs /dev
  /usr/bin/mkdir /dev/shm /dev/pts
  /usr/bin/mount -t tmpfs -o mode=1777,size=512m,nosuid,nodev,noexec tmpfs /dev/shm
  /usr/bin/mount -t devpts -o newinstance,ptmxmode=0666,mode=0620,nosuid,noexec devpts /dev/pts
  /usr/bin/ln -s pts/ptmx /dev/ptmx
  /usr/bin/mknod -m 666 /dev/null c 1 3
  /usr/bin/mknod -m 666 /dev/zero c 1 5
  /usr/bin/mknod -m 666 /dev/full c 1 7
  /usr/bin/mknod -m 666 /dev/random c 1 8
  /usr/bin/mknod -m 666 /dev/urandom c 1 9
  /usr/bin/ln -s /proc/self/fd /dev/fd
  /usr/bin/ln -s /proc/self/fd/0 /dev/stdin
  /usr/bin/ln -s /proc/self/fd/1 /dev/stdout
  /usr/bin/ln -s /proc/self/fd/2 /dev/stderr
  /usr/bin/mount -o remount,ro,nosuid,noexec,dev /dev
  /usr/sbin/ip link set lo up
  exec /usr/bin/setpriv --reuid "$1" --regid "$2" --clear-groups \
    --bounding-set=-all --inh-caps=-all --ambient-caps=-all --no-new-privs \
    /usr/bin/env -i PATH=/usr/sbin:/usr/bin:/bin HOME="$5/home" LC_ALL=C.UTF-8 \
    GITHUB_ACTIONS=true RUNNER_ENVIRONMENT=github-hosted MWD_PARENT_NET="$3" MWD_PARENT_MNT="$4" \
    /usr/bin/python3 -I -B "$6" MWD_SIX_PILLAR_MOUNT_DIAGNOSTIC_AUTHORIZED --mount-proof-only
 ' mwd-private-mount-proof "$(id -u)" "$(id -g)" "$parent_net" "$parent_mnt" "$work" "$harness"
echo 'MOUNT_DIAGNOSTIC_COMPLETE: no APK, ADB, AVD, install, financial or UI cases'
