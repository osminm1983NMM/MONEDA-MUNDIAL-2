#!/usr/bin/env bash
# AUDITED SDK54 51-case DRAFT: run the exact audited source only after verified original 25-case success.
# This file is not called by any current workflow; a new explicit owner marker is mandatory.
# Separate owner approval required; no physical device, production data or publication.
set -euo pipefail
umask 077
[[ $# == 7 && "$1" == MWD_AUDITED_SDK54_INTEGRATED_RUNTIME_AUTHORIZED ]] || exit 2
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted && "$(id -u)" != 0 ]] || exit 2
: "${RUNNER_TEMP:?}" "${ANDROID_HOME:?}" "${JAVA_HOME:?}" "${GITHUB_WORKSPACE:?}" "${GITHUB_SHA:?}" "${GITHUB_REF:?}"
[[ "$GITHUB_REF" == refs/heads/draft/demo-data-boundary-convergence-20261230 ]] || exit 2
[[ "${GITHUB_EVENT_NAME:-}" == push && "${GITHUB_RUN_ATTEMPT:-}" == 1 ]] || exit 2
test "$(git -C "$GITHUB_WORKSPACE" rev-parse HEAD)" = "$GITHUB_SHA"
git -C "$GITHUB_WORKSPACE" merge-base --is-ancestor ec10bb070405281704a508aa8829a081ed1ca05b "$GITHUB_SHA"
# Activation is forbidden until a separately reviewed recovery/approval workflow exists.
test -f "$GITHUB_WORKSPACE/.github/workflows/mwd-audited-sdk54-integrated-runtime-20261230.yml"
inner="$(realpath "$2")"
apk="$(realpath "$3")"
digest="$4"
harness="$(realpath "$5")"
launcher="$(realpath "$6")"
[[ "$inner" == "$(realpath "$GITHUB_WORKSPACE")"/scripts/proposals/mwd-future-offline-runtime-inner.draft.sh ]]
[[ "$harness" == "$(realpath "$GITHUB_WORKSPACE")"/scripts/proposals/mwd-six-pillar-host-runtime-launch-evidence.draft.py ]]
test "$(git -C "$GITHUB_WORKSPACE" hash-object --no-filters "$inner")" = 5122fdbffa4ed8e315ed378f65043fe4e4c08684
test "$(git -C "$GITHUB_WORKSPACE" hash-object --no-filters "$harness")" = c509964f22ceafd02d8f59125586eb8c7d86ec01
[[ "$launcher" == "$(realpath "$GITHUB_WORKSPACE")"/scripts/proposals/mwd-future-offline-runtime-launcher.draft.py ]]
test "$(git -C "$GITHUB_WORKSPACE" hash-object --no-filters "$launcher")" = c101a241da32078d8ed3ef441f40059d76e1adc6
test "$(git -C "$GITHUB_WORKSPACE" hash-object --no-filters "$GITHUB_WORKSPACE/scripts/proposals/mwd-future-offline-ui-suite.draft.py")" = 69bec88808778ba39ac35075585e1160955b9298
[[ "$apk" == "$(realpath "$RUNNER_TEMP")"/mwd-tracking-build.*/internal.apk && -s "$apk" && ! -L "$3" ]] || exit 2
[[ "$digest" =~ ^[a-f0-9]{64}$ && "$(sha256sum "$apk" | cut -d ' ' -f 1)" == "$digest" ]] || exit 2
root="$(realpath "$GITHUB_WORKSPACE")"
[[ "$(realpath "$0")" == "$root/scripts/proposals/run-mwd-audited-sdk54-integrated-runtime.draft.sh" ]]
cmp "$root/scripts/proposals/mwd-audited-sdk54-integrated-runtime-20261230.draft.yml" "$root/.github/workflows/mwd-audited-sdk54-integrated-runtime-20261230.yml"
test "$(git -C "$root" hash-object --no-filters "$root/scripts/proposals/verify-mwd-original-25-runtime-success.manual.py")" = 678af71bb85e14cf9645a05f2781521515fde485
outer_blob="$(git -C "$root" hash-object --no-filters "$root/scripts/proposals/run-mwd-audited-sdk54-integrated-runtime.draft.sh")"
workflow_blob="$(git -C "$root" hash-object --no-filters "$root/.github/workflows/mwd-audited-sdk54-integrated-runtime-20261230.yml")"
mapfile -t approval < <(git -C "$root" show "$GITHUB_SHA:docs/authorizations/mwd-audited-sdk54-integrated-runtime-20261230.txt")
[[ "${#approval[@]}" == 15 ]]
original_run="${approval[11]}"; original_job="${approval[12]}"; original_sha="${approval[13]}"
[[ "$original_run" =~ ^[1-9][0-9]{0,19}$ && "$original_job" =~ ^[1-9][0-9]{0,19}$ && "$original_sha" =~ ^[0-9a-f]{40}$ ]]
git -C "$root" show "$GITHUB_SHA:docs/authorizations/mwd-audited-sdk54-integrated-runtime-20261230.txt" | cmp - <(printf '%s\n' MWD_AUDITED_SDK54_INTEGRATED_RUNTIME_AUTHORIZED ec10bb070405281704a508aa8829a081ed1ca05b efc61e9bdc486514728a3f841bbcc28d151afdd3 5122fdbffa4ed8e315ed378f65043fe4e4c08684 c509964f22ceafd02d8f59125586eb8c7d86ec01 c101a241da32078d8ed3ef441f40059d76e1adc6 69bec88808778ba39ac35075585e1160955b9298 678af71bb85e14cf9645a05f2781521515fde485 "$outer_blob" "$workflow_blob" aef6396cb6ceaa22b2049e6acc5ee1686472f652 "$original_run" "$original_job" "$original_sha" 51)
# Proof is produced by the pinned, metadata/log-verifying workflow step. Its
# success is mandatory; mount-only or source-only cases never qualify.
proof="$(realpath "$7")"
[[ "$proof" == "$(realpath "$RUNNER_TEMP")"/mwd-original25-proof.* && -f "$proof" && ! -L "$7" ]] || exit 2
python3 -I -B - "$proof" "$original_run" "$original_job" "$original_sha" <<'PY'
import json,pathlib,re,sys
p=pathlib.Path(sys.argv[1])
if not 0 < p.stat().st_size <= 8192: raise SystemExit("Invalid original prerequisite proof size")
result=json.loads(p.read_text(encoding="utf-8"))
if not (isinstance(result,dict) and result.get("status")=="MWD_ORIGINAL_25_PROVENANCE_OK"
        and result.get("originalRun")==int(sys.argv[2]) and result.get("originalJob")==int(sys.argv[3])
        and result.get("originalHead")==sys.argv[4] and result.get("cases")==25
        and result.get("artifacts")==0 and re.fullmatch(r"[0-9a-f]{64}",result.get("originalApkSha256",""))):
    raise SystemExit("Original prerequisite proof mismatch")
PY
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
      /usr/bin/bash --noprofile --norc "$9" MWD_HARDENED_FUTURE_OFFLINE_UI_SUITE_AUTHORIZED "$3" "$4" "${10}" "${11}" "${12}" "${13}"
  ' mwd-private-avd "$(id -u)" "$(id -g)" "$parent_net" "$parent_mnt" "$work" "$ANDROID_HOME" "$JAVA_HOME" "$emulator_libs" "$inner" "$apk" "$digest" "$harness" "$launcher" "$RUNNER_TEMP"
