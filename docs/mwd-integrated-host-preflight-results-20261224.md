# Android integrated DEMO — host preflight result

2026-12-24. Owner authorized read-only diagnostics only.
Approval commit: 3b29743c9c8a97f5cab993968225994a7e3a45a1
Run: https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/51601990089
Job: 159492761762
Log timestamp: 14:12:33 UTC
Result: BLOCKED_KVM_ACCESS, exit 1 (intentional fail-closed policy).

Observed metadata: host_arch=x86_64, nonroot=true, usb_absent=true, KVM present=true, character_device=true, effective_rw=false, mode=0660, gid=991. No KVM open, boot, or isolation verification. No software-emulation capability verified. This applies only to the selected runner.

The validated financial source c73178c46383064a19448a3cea8822274f9726dd and successful protected build run 51599267188 remain unchanged. The APK was not retained.

## Runtime decision
Do not repeat the same permission-only diagnostic as a substitute for resolving host availability. Do not chmod, chown, add group memberships, escalate privileges, or bypass host policy. Consider either a disposable host whose administrator already grants the necessary KVM access or an explicitly approved software-only emulator feasibility assessment without KVM. A separate host/runtime procedure must establish isolation, SDK compatibility, boot and readiness before a fresh protected build and installation into an exclusively disposable emulator. No physical device or production systems are included. Host readiness is not established by this result.

No changes to main, Supabase, balances, permissions, or installed application.
