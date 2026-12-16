# Acceptance — Moneda Mundial LAB Offline

This is a synthetic UI rehearsal, not the existing DEMO or a real financial application.
Expected package: com.monedamundial.laboffline. Do not uninstall the existing app.

## Before installing
- Require successful native APK job and artifact from the official repository; verify SHA-256 against the included checksum and package identifier against build evidence.
- Verify APK signing succeeded. Rehearsal signing is not a production or Play Store signing identity.
- Extract the APK from its ZIP. Install only the independently named LAB Offline package, with the user's consent.
- No Supabase credentials, personal details, or real funds should be entered.

## Physical acceptance (not executed)
1. Install alongside the existing application; both launch independently.
2. Open LAB Offline. Confirm explicit fictitious/offline warning and no real-money controls.
3. Start a local fictional session; digital balance shows 1000 available, 200 reserved, 1200 total in test minor units.
4. Read coin balance: 5000 available, 100 reserved, 5100 total in test minor units.
5. Copy the displayed fictional remittance identifier and consult it; expected paid, USD principal 10.00, fee 1.00, total 11.00, HNL 250.00.
6. Consult the displayed fictional conversion identifier; expected confirmed, digital_to_coin, 100 digital and 200 coin minor units. Invalid identifiers must not return private data.
7. Background the app or sign out: previous financial view closes; start a new fictional session explicitly. Check that stale information is not displayed.
8. Enable airplane mode and repeat local reads. No network or real login needed.
9. Confirm existing DEMO still opens; do not initiate transfers or alter balances in that application.

Record APK SHA-256, device/Android version, case, observed result, pass/fail, and a screenshot if needed (no personal details).
No physical case is approved until performed on the device. Passing offline checks does not validate server-backed authentication, transfers, conversion writes, real balances or legal readiness.
