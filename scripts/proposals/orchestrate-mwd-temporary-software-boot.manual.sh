#!/usr/bin/env bash
# Draft orchestration only. Not registered as an automatic workflow.
# Caller must independently establish owner authorization, SDK license scope,
# trusted preinstalled SDK, and administrator-approved disposable runner.
set -euo pipefail
umask 077
[[ $# == 1 && "$1" == MWD_TEMP_SDK_AND_BOOT_AUTHORIZED ]] || exit 2
[[ "${MWD_SDK_LICENSE_SCOPE_REVIEWED:-}" == yes ]] || exit 2
[[ "$(id -u)" != 0 && "$(uname -m)" == x86_64 ]] || exit 2
[[ ! -e /dev/bus/usb && ! -L /dev/bus/usb ]] || exit 2
[[ ! -r /dev/kvm || ! -w /dev/kvm ]] || exit 2
: "${RUNNER_TEMP:?}" "${ANDROID_HOME:?}" "${JAVA_HOME:?}"
root="$(git rev-parse --show-toplevel)"
[[ -z "$(git status --porcelain --untracked-files=all)" ]] || exit 2
trusted="$(realpath -e "$ANDROID_HOME")"
java="$(realpath -e "$JAVA_HOME")"
work="$(mktemp -d "$RUNNER_TEMP/mwd-emulator-orchestration.XXXXXXXX")"
trap 'rm -rf -- "$work"' EXIT
mkdir "$work/mwd-sdk-input"
sdk_work="$(mktemp -d "$RUNNER_TEMP/mwd-sdk.XXXXXXXX")"
trap 'rm -rf -- "$sdk_work" "$work"' EXIT
git -C "$root" show 1044cdb66733b04f85db90e3a6fbd440ab2f11ed:scripts/proposals/provision-mwd-temporary-android-sdk.manual.sh > "$work/provision.sh"
git -C "$root" show 31082c7608e9237175a1f663782d0e0f33e0134a:scripts/proposals/probe-mwd-software-emulator-boot.manual.py > "$work/probe.py"
[[ "$(git hash-object --no-filters "$work/provision.sh")" == 2b5702fabb425402912aab9dc24cf9530413e4b4 ]] || exit 2
[[ "$(git hash-object --no-filters "$work/probe.py")" == e24313cc20614c14516cf61101c6c0d4fd0a4223 ]] || exit 2
# Acquisition is separate from execution; no new license acceptance.
bash "$work/provision.sh" MWD_TEMP_SDK_PROVISION_AUTHORIZED "$trusted" "$sdk_work"
(cd "$sdk_work/sdk" && sha256sum --check --strict "$sdk_work/sdk-evidence.sha256")
# Use only administrator-permitted network namespace creation; no host changes.
# If sudo/unshare is denied, stop. Emulator/ADB execute without elevated privilege.
sudo -n /usr/bin/unshare --net -- /bin/bash -euc '
  /usr/sbin/ip link set dev lo up
  exec /usr/bin/setpriv --reuid "$1" --regid "$2" --clear-groups --no-new-privs \
    /usr/bin/env -i PATH=/usr/bin:/bin LC_ALL=C JAVA_HOME="$3" \
    /usr/bin/python3 -I -B "$4" MWD_SOFTWARE_BOOT_FEASIBILITY_AUTHORIZED \
    --sdk "$5" --confirm-approved-disposable-host
' -- "$(id -u)" "$(id -g)" "$java" "$work/probe.py" "$sdk_work/sdk"
(cd "$sdk_work/sdk" && sha256sum --check --strict "$sdk_work/sdk-evidence.sha256")
[[ -z "$(git status --porcelain --untracked-files=all)" ]] || exit 2
echo 'PASS: software boot feasibility only; no APK built or installed. Temporary SDK cleanup follows.'
