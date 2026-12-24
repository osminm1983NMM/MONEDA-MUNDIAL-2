# Ubuntu local diagnostic — proposed fallback
The hosted diagnostic 51492395596 failed because KVM access, emulator and system image were unavailable. This does not establish the condition of the owner's Ubuntu computer. No remote access is assumed.

## Owner-side read-only commands
Run from the Ubuntu terminal, as the ordinary account, without connecting the phone. No sudo, installation or changes:
```bash
uname -m
if test -c /dev/kvm; then
  stat -c 'KVM mode: %a group: %G' /dev/kvm
  if test -r /dev/kvm && test -w /dev/kvm; then echo 'KVM access: yes'; else echo 'KVM access: no'; fi
else echo 'KVM device: absent'; fi
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Android/Sdk}}"
if test -d "$sdk"; then echo 'SDK: present'; else echo 'SDK: absent'; fi
for tool in platform-tools/adb emulator/emulator cmdline-tools/latest/bin/sdkmanager; do
  if test -x "$sdk/$tool"; then echo "$tool: present"; else echo "$tool: absent"; fi
done
if test -d "$sdk/system-images"; then
  find "$sdk/system-images" -maxdepth 4 -type f -name system.img -printf '%P\n'
fi
```

Share only this output, not passwords, environment dumps, device identifiers, tokens or other private information.

## Decision matrix
- KVM absent: owner checks supported CPU virtualization and firmware settings; no firmware changes implied.
- KVM access denied: ordinary administrator review of group membership; no world-writable device permissions or root execution.
- SDK missing: separate installation decision, official Android SDK tools only.
- SDK present, emulator or matching image missing: obtain approval and review exact official package versions.
- All present: separate authorized SDK acceleration preflight and disposable environment isolation review.
- Local access not possible: hosted provider must supply permitted KVM access and provisioned packages in the same disposable job.

No commands were run on the owner's computer. No APK download, install, main branch, Supabase, balances, or live financial operations. The 22 approved synthetic tests retain their existing scope.
