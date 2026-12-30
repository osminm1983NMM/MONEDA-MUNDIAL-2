#!/usr/bin/env bash
# Guest-only health draft; no APK or compilation. Explicit separate marker required.
# Disposable hosted runner with the same network/mount isolation as the previous job.
set -euo pipefail
umask 077
[[ $# == 4 && "$1" == MWD_GUEST_READINESS_3072_DIAGNOSTIC_AUTHORIZED ]] || exit 2
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted && "$(id -u)" != 0 ]] || exit 2
: "${RUNNER_TEMP:?}" "${ANDROID_HOME:?}" "${JAVA_HOME:?}" "${GITHUB_WORKSPACE:?}" "${GITHUB_SHA:?}" "${GITHUB_REF:?}"
[[ "$GITHUB_REF" == refs/heads/draft/host-memory-evidence-20261229 ]] || exit 2
test "$(git -C "$GITHUB_WORKSPACE" rev-parse HEAD)" = "$GITHUB_SHA"
inner="$(realpath "$2")"
diagnostic="$(realpath "$3")"
harness="$(realpath "$4")"
[[ "$inner" == "$(realpath "$GITHUB_WORKSPACE")"/scripts/proposals/mwd-guest-readiness-3072-inner-20261230.draft.sh ]]
[[ "$diagnostic" == "$(realpath "$GITHUB_WORKSPACE")"/scripts/proposals/mwd-guest-readiness-3072-20261230.draft.py ]]
[[ "$harness" == "$(realpath "$GITHUB_WORKSPACE")"/scripts/proposals/mwd-six-pillar-host-runtime-foreground-owner.draft.py ]]
test "$(git -C "$GITHUB_WORKSPACE" hash-object --no-filters "$inner")" = 750473cbe78f788d8470087bfb006b7def8d7245
test "$(git -C "$GITHUB_WORKSPACE" hash-object --no-filters "$diagnostic")" = 09064d76b7fa3d0b8c55f53a1d81f79f3ac46efe
test "$(git -C "$GITHUB_WORKSPACE" hash-object --no-filters "$harness")" = c509964f22ceafd02d8f59125586eb8c7d86ec01
root="$(realpath "$GITHUB_WORKSPACE")"
[[ "${GITHUB_EVENT_NAME:-}" == push && "${GITHUB_RUN_ATTEMPT:-}" == 1 ]] || exit 2
[[ "$(realpath "$0")" == "$root/scripts/proposals/run-mwd-guest-readiness-3072-20261230.draft.sh" ]]
hostobserver="$root/scripts/proposals/mwd-host-memory-observer-20261230.draft.py"
test "$(git -C "$root" hash-object --no-filters "$hostobserver")" = 0f223ea40bbc56a401ffc120016cd206e269413e
git -C "$root" merge-base --is-ancestor b89877aac8da13615646347f4e5aa28eeb2aebce "$GITHUB_SHA"
cmp "$root/scripts/proposals/mwd-guest-readiness-3072-20261230.draft.yml" "$root/.github/workflows/mwd-guest-readiness-3072-20261230.yml"
wrapper_sha="$(git -C "$root" hash-object --no-filters "$0")"
workflow_sha="$(git -C "$root" hash-object --no-filters "$root/.github/workflows/mwd-guest-readiness-3072-20261230.yml")"
git -C "$root" show "$GITHUB_SHA:docs/authorizations/mwd-guest-readiness-3072-20261230.txt" | cmp - <(printf '%s\n' MWD_GUEST_READINESS_3072_DIAGNOSTIC_AUTHORIZED b89877aac8da13615646347f4e5aa28eeb2aebce "$wrapper_sha" 750473cbe78f788d8470087bfb006b7def8d7245 09064d76b7fa3d0b8c55f53a1d81f79f3ac46efe 0f223ea40bbc56a401ffc120016cd206e269413e c509964f22ceafd02d8f59125586eb8c7d86ec01 "$workflow_sha" 52781521888 163371367931 NO_APK)
work="$(mktemp -d "$RUNNER_TEMP/mwd-host-avd.XXXXXXXX")"
observer_pid=""
cleanup(){
  rc=$?
  trap - EXIT
  if [[ -n "$observer_pid" ]]; then
    kill -TERM "$observer_pid" 2>/dev/null || true
    if ! wait "$observer_pid"; then
      echo 'MWD_HOST_MEMORY_OBSERVER_INCOMPLETE' >&2
      if [[ "$rc" == 0 ]]; then rc=4; fi
    fi
  fi
  rm -rf -- "$work"
  exit "$rc"
}
trap cleanup EXIT
sdk="$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager"
avdmanager="$ANDROID_HOME/cmdline-tools/latest/bin/avdmanager"
adb="$ANDROID_HOME/platform-tools/adb"
emulator="$ANDROID_HOME/emulator/emulator"
export ANDROID_AVD_HOME="$work/avds"
export ANDROID_USER_HOME="$work/android-user"
mkdir "$ANDROID_AVD_HOME" "$ANDROID_USER_HOME" "$work/home"
# Official SDK components only, with existing runner license acceptance.
# No sudo, chmod of /dev/kvm, group changes, or physical Android devices.
test -x "$sdk" && test -x "$avdmanager"
image='system-images;android-35;google_apis;x86_64'
timeout 15m "$sdk" --sdk_root="$ANDROID_HOME" --install emulator platform-tools "$image" </dev/null
test -x "$emulator" && test -x "$adb"
export PATH="$ANDROID_HOME/platform-tools:$PATH"

# Explicit runtime-library allowlist reused from the prior dependency proposal.
# Download/extract missing Ubuntu packages into temporary storage; no system package installs.
mkdir "$work/debs" "$work/libs"
(
 cd "$work/debs"
 for package in libpulse0 libsndfile1 libflac14 libogg0 libvorbis0a libvorbisenc2 libopus0 libmpg123-0t64 libmp3lame0 libasyncns0; do
   if dpkg-query -W -f='${db:Status-Status}' "$package" 2>/dev/null | grep -qx installed; then continue; fi
   candidate="$(apt-cache policy "$package" | awk '$1 == "Candidate:" {print $2}')"
   [[ -n "$candidate" && "$candidate" != "(none)" ]] || { echo "BLOCKED: missing official candidate $package" >&2; exit 3; }
   timeout 2m apt-get download "$package=$candidate"
   shopt -s nullglob
   archives=("$package"_*.deb)
   [[ "${#archives[@]}" == 1 ]]
   [[ "$(dpkg-deb -f "${archives[0]}" Package)" == "$package" ]]
   [[ "$(dpkg-deb -f "${archives[0]}" Architecture)" == amd64 ]]
   dpkg-deb -x "${archives[0]}" "$work/libs"
 done
)
sdkroot="$(realpath "$ANDROID_HOME/emulator")"
lib="$work/libs/usr/lib/x86_64-linux-gnu"
paths=("$lib" "$lib/pulseaudio")
for rel in lib64 lib64/qt/lib lib64/gles_swiftshader lib64/gles_angle lib64/vulkan qemu/linux-x86_64; do
  if [[ -d "$sdkroot/$rel" ]]; then
    resolved="$(realpath "$sdkroot/$rel")"
    [[ "$resolved" == "$sdkroot/"* ]] || exit 3
    paths+=("$resolved")
  fi
done
emulator_libs="$(IFS=:; echo "${paths[*]}")"
qemu="$sdkroot/qemu/linux-x86_64/qemu-system-x86_64"
test -f "$qemu"
LD_LIBRARY_PATH="$emulator_libs" ldd "$qemu" > "$work/linker.txt"
if grep -q 'not found' "$work/linker.txt"; then
  grep 'not found' "$work/linker.txt"
  echo 'BLOCKED: unresolved emulator runtime libraries' >&2
  exit 3
fi
LD_LIBRARY_PATH="$emulator_libs" "$emulator" -version
help="$(LD_LIBRARY_PATH="$emulator_libs" "$emulator" -help-accel 2>&1)"
grep -Eiq '(^|[[:space:]])off([[:space:][:punct:]]|$)' <<< "$help"

# AVD provisioning is outside the namespace; neither adb nor the emulator is started here.
printf 'no\n' | "$avdmanager" create avd --name mwd_host_isolated_runtime --package "$image" --force
config="$ANDROID_AVD_HOME/mwd_host_isolated_runtime.avd/config.ini"
grep -Eq '^image\.sysdir\.1=(.*/)?system-images/android-35/google_apis/x86_64/?$' "$config"
# Observe host memory before the isolated /sys mount hides cgroup counters.
python3 -I -B "$hostobserver" preflight
python3 -I -B "$hostobserver" observe &
observer_pid=$!
kill -0 "$observer_pid"
parent_net="$(readlink /proc/self/ns/net)"
parent_mnt="$(readlink /proc/self/ns/mnt)"
# Privileged setup occurs only in transient namespaces on the GitHub disposable runner.
# No host KVM group, chmod, system package installation, interface or firewall changes.
timeout 55m sudo -n /usr/bin/unshare --net --mount --propagation private -- \
  /usr/bin/bash --noprofile --norc -c '
    set -euo pipefail
    [[ $# == 12 && "$1" != 0 ]]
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
      GITHUB_ACTIONS=true RUNNER_ENVIRONMENT=github-hosted ANDROID_HOME="$6" ANDROID_SDK_ROOT="$6" \
      JAVA_HOME="$7" ANDROID_AVD_HOME="$5/avds" ANDROID_USER_HOME="$5/android-user" \
      LD_LIBRARY_PATH="$8" XDG_RUNTIME_DIR="$5/home" RUNNER_TEMP="${12}" \
      /usr/bin/bash --noprofile --norc "$9" MWD_GUEST_READINESS_3072_DIAGNOSTIC_AUTHORIZED "$3" "$4" "${10}" "${11}"
  ' mwd-private-avd "$(id -u)" "$(id -g)" "$parent_net" "$parent_mnt" "$work" "$ANDROID_HOME" "$JAVA_HOME" "$emulator_libs" "$inner" "$diagnostic" "$harness" "$RUNNER_TEMP"
