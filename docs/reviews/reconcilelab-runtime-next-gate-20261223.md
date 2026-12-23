# Android runtime decision — 2026-12-23

Evidence: https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/51403470822

SDK emulator 37.3.10 reports hardware acceleration required and software TCG unsupported. Dependency inspection succeeded, not boot or APK acceptance. Do not set ANDROID_I_WANT_MY_TCG or attempt privilege escalation on hosted runners. Prior KVM diagnostic reported access denied.

Preferred next route: owner-controlled Ubuntu computer, read-only checks `id`, `ls -l /dev/kvm`, `test -r /dev/kvm && test -w /dev/kvm`, `emulator -accel-check` if installed. No sudo, no changes, no boot. Alternative: approved isolated runner with supported KVM access, verified before build. Do not attach a persistent self-hosted runner to the public repository.

Separate authorization required for fresh protected build, disposable emulator boot and offline APK installation. Verify ABI, exact hash and signer, isolated network and private ADB, no physical phone, cleanup. Candidate displays only offline safety screen; no financial UI acceptance. Remittance, variable supply and stable reserve modules remain isolated synthetic proposals; no production integration or money movement.
