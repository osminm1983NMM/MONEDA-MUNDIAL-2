# Android runtime acceptance — draft, not authorized or executed

## Proven starting point
- Frozen, offline-only APK source: 682951d52e6a3ccc03c4b4b4ab69b1343e70e6a3.
- Previous validation: 14/14 synthetic checks, run 51873602230.
- Previous protected compilation/static inspection: run 51874156007, success. APK and ephemeral signing key were destroyed, not uploaded.
- New runtime acceptance requires separate owner authorization and a fresh temporary rebuild from exactly that frozen source. The new disposable signature and APK digest will differ; pin and verify the actual newly generated digest, not the historical digest.

## Prepared parallel blocks
1. Emulator infrastructure: inspect hosted KVM availability and SDK tools, prepare one disposable AOSP Android 35 x86_64 AVD; no host permission, group, physical device, or production changes. Fail closed if KVM, tool availability, image setup or boot fails. No automatic no-KVM fallback.
2. Functional runtime harness: install only the freshly rebuilt and statically inspected internal package on that unique temporary emulator; no APK distribution. Before installation, disconnect AVD Wi-Fi and mobile data and enable airplane mode, validate package not previously present and serial/AVD identity.
3. Remittance and digital asset acceptance: the 13 checks below. Warnings, receipts and amounts are fictional only.
4. Evidence and cleanup: require 13/13 explicit successes and uninstall on normal completion or failure; terminate and remove the AVD. A UI automation or environment failure is NOT functional acceptance. Do not retain APK, key, screenshots or UI dumps. Report actual outcomes and first blocker; do not inflate counts.

## Draft implementation (not run)
- `scripts/proposals/run-mwd-tracking-runtime.manual.sh` — blob 7a07ab14e0e33d5acb37c9dc8cf30463f4925776, isolated launcher.
- `scripts/proposals/mwd-tracking-runtime-acceptance.manual.py` — blob 68e1baf9aa3fcdcac1bf8eb05a70eba20be36587, UI harness.
- Both require the explicit runtime authorization argument, restrict execution to the hosted runner, and do not start automatically. The existing build workflow is unchanged and still only performs compilation/static inspection.
- Before authorizing execution, a separate guarded workflow should pin both draft files and the old build script, verify the prior build and 14-check validation evidence via API, use an exact new approval marker, check out the frozen candidate in the existing disposable build directory, and build/sign/static-inspect it first. Then invoke the launcher in that same directory while the APK still exists, with the newly produced sha256. Read-only GitHub permissions; no releases, artifacts, deployment, environment secrets or financial accounts.
- Suggested workflow budget: 60 minutes, including bounded boot and 20-minute UI suite. If infrastructure fails, record blocked; retry only after specific authorization. UI labels and disabled-state accessibility are based on source review and may need adjustment empirically; no runtime claim before execution.

| # | Acceptance check | Expected |
|---|---|---|
| 1 | Launcher opens | MONEDA MUNDIAL 2.0, DEMO OFFLINE, no real money |
| 2 | Default remittance | USD 100.00, fee 2.00, total 102.00, HNL 2500.00 fictional |
| 3 | Invalid zero amount | Error text, calculation and progression disabled |
| 4 | Custom decimal | USD 12.34, total 14.34, HNL 308.50; unapplied amount blocks progression |
| 5 | Confirmation | Confirmed DEMO, one in-memory event |
| 6 | Receipts | One receipt after two saves, duplicate prevented |
| 7 | Delivery | Simulated delivery, same receipt updated |
| 8 | Refund | Terminal simulated refund, correct filter, no financial validity |
| 9 | Cancellation | Separate synthetic order, terminal, receipt count 2 |
| 10 | Expiry | Separate synthetic order, terminal, receipt count 3 |
| 11 | Independent assets | Real reserves and market price unverified, no issuance/redemption authorized; no impact on remittances |
| 12 | Language | English/Spanish switch, fictional quote preserved |
| 13 | Relaunch | Default amount and 0/20 receipts after force-stop and restart |

## Boundaries
No Supabase, balance, main branch, installed application on the user's device, production or real funds changes. Runtime checks do not validate network services, payment rail, legal compliance, actual asset reserves or physical device compatibility. The separate reconciliation-preview draft is not included. No execution performed by this preparation.
