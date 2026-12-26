#!/usr/bin/env bash
# Read-only Ubuntu host readiness inventory for Moneda Mundial DEMO.
# Manual use only. Does NOT start adb, probe a phone, launch an emulator,
# open KVM, install packages, modify permissions, read credentials, or use network.
set -euo pipefail
[[ $# == 1 && "$1" == MWD_LOCAL_READONLY_READINESS_AUTHORIZED ]] || {
  printf '%s\n' 'Uso: bash mwd-local-ubuntu-readiness.manual.sh MWD_LOCAL_READONLY_READINESS_AUTHORIZED' >&2
  exit 2
}
yesno() { if "$@" >/dev/null 2>&1; then printf 'yes'; else printf 'no'; fi; }
tool() { command -v "$1" >/dev/null 2>&1; }
emit() { printf '%s=%s\n' "$1" "$2"; }
arch="$(uname -m)"
case "$arch" in x86_64|aarch64|arm64) ;; *) arch=other;; esac
os="$(uname -s)"
[[ "$os" == Linux ]] || os=other
emit platform "$os"
emit architecture "$arch"
ubuntu=no
if [[ -r /etc/os-release ]] && grep -Eq '^ID="?ubuntu"?$' /etc/os-release; then ubuntu=yes; fi
emit ubuntu "$ubuntu"
emit current_user_nonroot "$(yesno test "$(id -u)" -ne 0)"
for c in git node npm java python3 adb sdkmanager avdmanager emulator; do
 emit "command_$c" "$(yesno tool "$c")"
done
# Check only conventional candidate locations. Do not enumerate user folders,
# read shell history/configuration, display paths or start SDK executables.
sdk=""
for candidate in "${ANDROID_HOME:-}" "${ANDROID_SDK_ROOT:-}" "${HOME:-}/Android/Sdk" /usr/lib/android-sdk; do
 if [[ -n "$candidate" && -d "$candidate" && -d "$candidate/platform-tools" ]]; then sdk="$candidate"; break; fi
done
if [[ -n "$sdk" ]]; then
 emit sdk_directory yes
 emit sdk_adb_binary "$(yesno test -x "$sdk/platform-tools/adb")"
 emit sdk_emulator_binary "$(yesno test -x "$sdk/emulator/emulator")"
 emit sdk_manager_binary "$(yesno test -x "$sdk/cmdline-tools/latest/bin/sdkmanager")"
 emit sdk_avd_manager_binary "$(yesno test -x "$sdk/cmdline-tools/latest/bin/avdmanager")"
 emit sdk_android35_default_x86_64 "$(yesno test -f "$sdk/system-images/android-35/default/x86_64/package.xml")"
else
 emit sdk_directory no
 for item in adb_binary emulator_binary manager_binary avd_manager_binary android35_default_x86_64; do emit "sdk_$item" no; done
fi
# File metadata/read-write access predicates only; never open /dev/kvm.
emit kvm_character_device "$(yesno test -c /dev/kvm)"
emit kvm_user_can_read "$(yesno test -r /dev/kvm)"
emit kvm_user_can_write "$(yesno test -w /dev/kvm)"
if [[ -r /proc/cpuinfo ]] && grep -Eq '(^|[[:space:]])(vmx|svm)([[:space:]]|$)' /proc/cpuinfo; then
 emit cpu_x86_virtualization_flag yes
else
 emit cpu_x86_virtualization_flag no
fi
if [[ -r /proc/meminfo ]]; then
 memory="$(awk '/^MemTotal:/ {print $2;exit}' /proc/meminfo)"
 if [[ "$memory" =~ ^[0-9]+$ ]]; then emit ram_mib "$((memory/1024))"; fi
fi
# Report available space for a prospective temporary build in the current mount.
if tool df; then
 space="$(df -Pk -- . | awk 'NR==2{print $4}')"
 if [[ "$space" =~ ^[0-9]+$ ]]; then emit cwd_available_mib "$((space/1024))"; fi
fi
emit phone_contacted no
emit adb_server_started no
emit kvm_device_opened no
emit emulator_started no
emit packages_installed no
emit permissions_changed no
emit network_attempted no
emit apk_built_or_installed no
emit result READONLY_INVENTORY_ONLY
