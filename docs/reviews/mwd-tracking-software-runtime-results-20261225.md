# Software-only Android runtime attempt — blocked before boot

Owner authorization 4cba48e52e5bcd5cb1e64b398dcfc23402d25504; [run 51877206717](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/51877206717), job 160387851499 completed/failure. Authorization/source gate and Node/Java setup succeeded. Android SDK software runner reached official emulator 37.3.10.0 and the Android 35 default x86_64 image.

Actual log: BLOCKED: software AVD did not connect within 5m. Emulator explicitly rejected ordinary -accel off and reported that hardware acceleration is required or ANDROID_I_WANT_MY_TCG=yes may be set to force TCG software emulation. There was no SOFTWARE_AVD_BOOT_OK, fresh build, installation or executed UI case; 0/13. This is an emulator infrastructure failure, not evidence of an app-runtime problem.

A separate bounded TCG-opt-in attempt may be considered with explicit authorization. It must not change host KVM permissions or group membership, must stop immediately on exited emulator and must suppress optional metrics, with no build until boot completes. Forced software performance and boot compatibility remain unproven. Alternatively validate on owner-approved isolated hardware/physical development device at a later intervention.

No live balances, Supabase, main, installed user application or APK distribution changes.
