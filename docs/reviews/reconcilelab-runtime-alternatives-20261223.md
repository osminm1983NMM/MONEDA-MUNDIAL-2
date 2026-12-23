# Runtime acceptance alternatives
Evidence: run 51396518410 found x86_64, virtualization flags, KVM device mode 660 group kvm, access denied. Run 51397343863 rejected scoped sudo group selection. No emulator installation or boot established.
Do not retry privileged access or change device permissions under existing authorization.
Preferred alternative: disposable hosted runner using official emulator with software CPU emulation (-accel off), only if supported by selected emulator/system image. Inspect exact candidate ABI first; pin system image and emulator revision; budget a bounded boot timeout; isolate networking before boot; no production credentials; separate owner authorization required. Performance and compatibility remain unknown.
Fallback: owner-controlled Ubuntu host, read-only virtualization check first, no permission changes or physical device connection. Do not register a persistent self-hosted runner on the public repository.
Fresh protected APK build and exact binary inspection required before runtime installation. Existing candidate offline UI only; no financial feature acceptance. No APK retained from prior build.
