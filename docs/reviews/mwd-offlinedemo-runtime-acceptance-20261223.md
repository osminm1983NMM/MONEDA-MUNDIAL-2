# Offline financial DEMO runtime acceptance — 2026-12-23
Source: 0d06d0f0aa6f09a3d16e31b4071c1125e64e35bd. Package: com.monedamundial.app.offlinedemo.
Evidence: synthetic run 51446312195 (121/121), export run 51448997058 (success). Native build run 51450326180 was still in progress when this protocol was prepared. No APK acceptance yet.

## Prerequisites (separate authorization)
- Confirm native build and binary inspection success from complete logs; do not infer success from setup or queue status.
- Read-only acceleration diagnostic on owner-controlled Ubuntu or explicitly approved disposable KVM-capable runner. Prior hosted KVM access was denied (run 51403470822); no bypass, no persistent public-repository runner, no physical phone.
- Current build deletes its APK and ephemeral signing key. For runtime acceptance, use a freshly authorized protected build in the same isolated session as emulator verification, record its own binary SHA-256 and signer; never claim the earlier binary was tested.
- Verify real manifest, restricted permissions, ABI and signer before installation. Keep emulator networking isolated and ADB private. No credentials, real financial accounts, publishing or deployment.

## Expected fixture screen (source review, not observed runtime)
At launch and after force-stop/relaunch, check all scrollable sections and preserve screenshots/UI evidence:
- Moneda Mundial 2.0; DEMO — SIN DINERO REAL.
- Remesas USD–HNL: historical simulated reconciliation coincides; USD net minor units 0; HNL historical payout minor units 250000.
- Moneda Mundial Digital: synthetic arithmetic coverage yes; pending redemption USD minor units 1000.
- Coin Wins (provisional name): synthetic issued units 0; reserved units 100.
- Warning: no financial connection, real operations, verified reserves or verified provider. No login, sensitive input, actual transfers, conversion or issuance controls.
- A blocked preview, crash, unexpected permissions/controls, incorrect value or missing section is a failure, not acceptance.

Record revision, binary hash, signer, emulator ABI/API, launch and relaunch evidence, isolation and cleanup. This verifies only the read-only financial DEMO, not production remittances, reserves or app distribution. No changes to Supabase, balances, main or installed application.
