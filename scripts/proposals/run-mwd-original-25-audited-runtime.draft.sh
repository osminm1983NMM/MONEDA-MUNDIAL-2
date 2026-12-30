#!/usr/bin/env bash
# ORIGINAL 25-CASE RECOVERY DRAFT: run a fresh, source-pinned internal APK under host isolation.
# This file is not called by any current workflow; a new explicit owner marker is mandatory.
# Separate owner approval required; no physical device, production data or publication.
set -euo pipefail
umask 077
[[ $# == 6 && "$1" == MWD_ORIGINAL_25_AUDITED_RUNTIME_AUTHORIZED ]] || exit 2
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted && "$(id -u)" != 0 ]] || exit 2
: "${RUNNER_TEMP:?}" "${ANDROID_HOME:?}" "${JAVA_HOME:?}" "${GITHUB_WORKSPACE:?}" "${GITHUB_SHA:?}" "${GITHUB_REF:?}"
[[ "$GITHUB_REF" == refs/heads/draft/original-25-audited-lock-recovery-20261230 ]] || exit 2
[[ "${GITHUB_EVENT_NAME:-}" == push && "${GITHUB_RUN_ATTEMPT:-}" == 1 ]] || exit 2
test "$(git -C "$GITHUB_WORKSPACE" rev-parse HEAD)" = "$GITHUB_SHA"
git -C "$GITHUB_WORKSPACE" merge-base --is-ancestor 1c589c3244ced5aada14edb87ea77535d640327d "$GITHUB_SHA"
# Activation is forbidden until a separately reviewed recovery/approval workflow exists.
test -f "$GITHUB_WORKSPACE/.github/workflows/mwd-original-25-audited-runtime-20261230.yml"
inner="$(realpath "$2")"
apk="$(realpath "$3")"
digest="$4"
harness="$(realpath "$5")"
launcher="$(realpath "$6")"
[[ "$inner" == "$(realpath "$GITHUB_WORKSPACE")"/scripts/proposals/mwd-original-25-audited-runtime-inner.draft.sh ]]
[[ "$harness" == "$(realpath "$GITHUB_WORKSPACE")"/scripts/proposals/mwd-original-25-audited-runtime-harness.draft.py ]]
test "$(git -C "$GITHUB_WORKSPACE" hash-object --no-filters "$inner")" = 6e50e4cdea75a454172e1af475f10fa596426199
test "$(git -C "$GITHUB_WORKSPACE" hash-object --no-filters "$harness")" = c509964f22ceafd02d8f59125586eb8c7d86ec01
[[ "$launcher" == "$(realpath "$GITHUB_WORKSPACE")"/scripts/proposals/mwd-original-25-audited-runtime-launcher.draft.py ]]
test "$(git -C "$GITHUB_WORKSPACE" hash-object --no-filters "$launcher")" = 94babcac130d99c47a34471a7634bc0d9175d2ea
[[ "$apk" == "$(realpath "$RUNNER_TEMP")"/mwd-tracking-build.*/internal.apk && -s "$apk" && ! -L "$3" ]] || exit 2
[[ "$digest" =~ ^[a-f0-9]{64}$ && "$(sha256sum "$apk" | cut -d ' ' -f 1)" == "$digest" ]] || exit 2
root="$(realpath "$GITHUB_WORKSPACE")"
[[ "$(realpath "$0")" == "$root/scripts/proposals/run-mwd-original-25-audited-runtime.draft.sh" ]]
cmp "$root/scripts/proposals/mwd-original-25-audited-runtime-20261230.draft.yml" "$root/.github/workflows/mwd-original-25-audited-runtime-20261230.yml"
outer_blob="$(git -C "$root" hash-object --no-filters "$root/scripts/proposals/run-mwd-original-25-audited-runtime.draft.sh")"
workflow_blob="$(git -C "$root" hash-object --no-filters "$root/.github/workflows/mwd-original-25-audited-runtime-20261230.yml")"
git -C "$root" show "$GITHUB_SHA:docs/authorizations/mwd-original-25-audited-runtime-20261230.txt" | cmp - <(printf '%s\n' MWD_ORIGINAL_25_AUDITED_RUNTIME_AUTHORIZED 1c589c3244ced5aada14edb87ea77535d640327d 7c3befd31b316f4fb1b52aa5dd64188e829bd88f 6e50e4cdea75a454172e1af475f10fa596426199 c509964f22ceafd02d8f59125586eb8c7d86ec01 94babcac130d99c47a34471a7634bc0d9175d2ea "$outer_blob" "$workflow_blob" 25)
work="$(mktemp -d "$RUNNER_TEMP/mwd-host-avd.XXXXXXXX")"
trap 'rm -rf -- "$work"' EXIT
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
parent_net="$(readlink /proc/self/ns/net)"
parent_mnt="$(readlink /proc/self/ns/mnt)"
# Privileged setup occurs only in transient namespaces on the GitHub disposable runner.
# No host KVM group, chmod, system package installation, interface or firewall changes.
timeout 125m sudo -n /usr/bin/unshare --net --mount --propagation private -- \
  /usr/bin/bash --noprofile --norc -c '
    set -euo pipefail
    [[ $# == 14 && "$1" != 0 ]]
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
      LD_LIBRARY_PATH="$8" XDG_RUNTIME_DIR="$5/home" RUNNER_TEMP="${14}" \
      /usr/bin/bash --noprofile --norc "$9" MWD_ORIGINAL_25_AUDITED_RUNTIME_AUTHORIZED "$3" "$4" "${10}" "${11}" "${12}" "${13}"
  ' mwd-private-avd "$(id -u)" "$(id -g)" "$parent_net" "$parent_mnt" "$work" "$ANDROID_HOME" "$JAVA_HOME" "$emulator_libs" "$inner" "$apk" "$digest" "$harness" "$launcher" "$RUNNER_TEMP"
