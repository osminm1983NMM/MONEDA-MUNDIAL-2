#!/usr/bin/env bash
# Read-only Linux host diagnostic. No sudo, installs, permission changes, ADB or emulator boot.
set -euo pipefail
[[ $# == 1 && "$1" == MWD_KVM_DIAGNOSTIC_AUTHORIZED ]] || exit 2
[[ "$(uname -s)" == Linux ]] || { echo 'BLOCKED: non-Linux host'; exit 1; }
printf 'Architecture: %s\n' "$(uname -m)"
if grep -Eq '^flags[[:space:]]*:.*[[:space:]](vmx|svm)([[:space:]]|$)' /proc/cpuinfo; then
  echo 'CPU virtualization flag: present'
else
  echo 'CPU virtualization flag: not exposed'
fi
if [[ ! -e /dev/kvm ]]; then echo 'KVM device: absent'
elif [[ ! -c /dev/kvm ]]; then echo 'KVM device: not a character device'
else
  echo 'KVM device: present'
  stat -c 'KVM permissions: %a; group: %G' /dev/kvm
  if [[ -r /dev/kvm && -w /dev/kvm ]]; then echo 'KVM access: readable and writable'
  else echo 'KVM access: denied to current process'; fi
fi
for mod in kvm kvm_intel kvm_amd; do
  if [[ -d "/sys/module/$mod" ]]; then printf 'Kernel module %s: present\n' "$mod"; fi
done
echo 'Diagnostic only; does not establish emulator runtime acceptance.'
