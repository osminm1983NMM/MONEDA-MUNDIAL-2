# TCG Android result: boot and protected build passed; runtime preflight blocked

Explicit owner approval eb8f5891bc421e5e7cc5349accd58793b2f95dae. [Run 51878123811](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/51878123811), job 160390842944, completed/failure overall. Frozen candidate source 682951d52e6a3ccc03c4b4b4ab69b1343e70e6a3.

- Approval, frozen source and setup steps passed.
- TCG_AVD_BOOT_OK: software emulator boot completed before the protected build.
- Gradle BUILD SUCCESSFUL in 6m2s; the npm audit in this isolated run reported 0 vulnerabilities (not an exhaustive security certification).
- APK SHA-256 1030a1661a4f3e9b2e5a3d2956a8fec649b9d430bd8e8cfbe2336dabf0449438; 34,511,647 bytes; v2 and v3 signatures verified, one temporary internal signer.
- Static inspector TRACKING_APK_STATIC_INSPECTION_OK; bundled JS/archive verified, arm64-v8a and x86_64 each 14 libraries; manifest SHA-256 d3c7e50f482e01e8bc39055b0919a2b702d81db2a3e1126d2adb50d7d4186ab1; package com.monedamundial.app.reconcilelab 2.0.0; permissions only VIBRATE and package DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION. INTERNET absent.
- Runtime guard blocked BEFORE installation: MWD_TRACKING_RUNTIME_NOT_ACCEPTED: 0/13 completed; adb failed (20): cmd: Can't find service: phone. The likely command was svc data disable, after airplane mode and Wi-Fi commands, before any adb install. Need verify whether telephony is absent or only unavailable before accommodating it. This is pre-install infrastructure/isolation failure, not a UI assertion or financial failure.
- Fix must preserve all isolation: distinguish absent telephony feature/service versus delayed/unavailable service; confirm no active network; verify airplane mode and disabled Wi-Fi; do not waive gates. Further attempt separately authorized.
- Temporary key and APK discarded. No personal device, production network, Supabase, balances, main, user-installed app or real funds modified. Runtime and integrated-candidate acceptance remain pending.
