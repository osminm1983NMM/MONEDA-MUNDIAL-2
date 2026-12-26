#!/usr/bin/env bash
# DRAFT: optional owner-side read-only Ubuntu Android readiness report.
# Run manually only when the owner is available and approves this diagnostic.
# No sudo, installation, group/permission changes, adb daemon, physical device or APK.
set -euo pipefail
[[ $# == 1 && "$1" == MWD_LOCAL_ANDROID_READINESS_AUTHORIZED ]] || {
  echo 'Local readiness requires separate owner approval.' >&2; exit 2;
}
[[ "$(uname -s)" == Linux && "$(id -u)" != 0 ]] || {
  echo 'Run as ordinary user on Ubuntu/Linux; no sudo.' >&2; exit 2;
}
report(){ printf '%s=%s\n' "$1" "$2"; }
report MODE READ_ONLY
report ARCH "$(uname -m)"
if grep -Eq '^flags[[:space:]]*:.*\b(vmx|svm)\b' /proc/cpuinfo; then report CPU_VIRTUALIZATION advertised; else report CPU_VIRTUALIZATION not_detected; fi
if [[ -c /dev/kvm ]]; then
  report KVM_DEVICE present
  if [[ -r /dev/kvm && -w /dev/kvm ]]; then report KVM_CURRENT_USER_ACCESS read_write; else report KVM_CURRENT_USER_ACCESS unavailable; fi
else
  report KVM_DEVICE absent
  report KVM_CURRENT_USER_ACCESS unavailable
fi
if command -v node >/dev/null; then report NODE_VERSION "$(node --version 2>/dev/null || echo unavailable)"; else report NODE_VERSION unavailable; fi
if command -v java >/dev/null; then report JAVA_VERSION "$(java -version 2>&1 | head -n 1 || true)"; else report JAVA_VERSION unavailable; fi
sdk=""
for candidate in "${ANDROID_HOME:-}" "${ANDROID_SDK_ROOT:-}" "$HOME/Android/Sdk"; do
  if [[ -n "$candidate" && -d "$candidate" ]]; then sdk="$candidate"; break; fi
done
if [[ -n "$sdk" ]]; then
  report SDK present
  [[ -x "$sdk/platform-tools/adb" ]] && report ADB_BINARY present || report ADB_BINARY unavailable
  [[ -x "$sdk/cmdline-tools/latest/bin/sdkmanager" ]] && report SDK_MANAGER present || report SDK_MANAGER unavailable
  if [[ -x "$sdk/emulator/emulator" ]]; then
    report EMULATOR_BINARY present
    # Only acceleration capability; never create or start an AVD.
    if timeout 15s "$sdk/emulator/emulator" -accel-check > /dev/null 2>&1; then
      report EMULATOR_ACCELERATION_CHECK passed
    else
      report EMULATOR_ACCELERATION_CHECK unavailable_or_failed
    fi
  else
    report EMULATOR_BINARY unavailable
  fi
  [[ -d "$sdk/system-images/android-35/google_apis/x86_64" ]] && report API35_GOOGLE_APIS_IMAGE present || report API35_GOOGLE_APIS_IMAGE unavailable
else
  report SDK unavailable
fi
report APK_ACTION none
report ADB_SERVER_ACTION none
report SUBJECT user_machine_only
echo 'READINESS_ONLY: a passing check does not authorize an emulator boot or APK installation.'
