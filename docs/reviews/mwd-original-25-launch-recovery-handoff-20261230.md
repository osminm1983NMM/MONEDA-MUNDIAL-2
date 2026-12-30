# Original 25-case runtime: failure boundary and recovery handoff (2026-12-30)

Status: inactive; no new build, emulator installation, runtime check or authorization. This is a source/evidence review, not an acceptance.

## Verified predecessor

- [Run 52528162824](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/52528162824) / job 162514445480 failed; source 4fd65289cdc4ae7fef9516e071abced544e22857.
- Audit returned zero vulnerabilities **at that date**, static APK inspection succeeded, private mount proof succeeded, API 35 boot completed in 486 seconds, guest airplane mode and disabled Wi-Fi verified, installation and installed digest verified.
- Launcher returned status ok and code 0 after 25.8 seconds. Even after four minutes, resumed activity was observed but title and offline banner were not. The crash buffer did not contain the candidate markers. Neither fact proves a React Native error, ANR or successful UI.
- Exact result: 0/25. Earlier run 52137611586 failed at launch; run 52525909007 stopped at audit before a build. No new historical runtime acceptance was located in the recent relevant runs.

## Technical next gate

The current diagnostic harness (blob c509964f22ceafd02d8f59125586eb8c7d86ec01) adds guest HOME baseline, fresh hierarchy classification, window focus, process-scoped JS/bundle error markers, and candidate-specific ANR detection. The sequence of its 25 result labels is identical to predecessor blob f018ee273a900b20f4b576f02e80f2bdddf4dddc. It does not waive exact title/banner IDs, package identity, private namespaces or cleanup. Its added diagnostics have not been runtime verified. The manual offline log reviewer supplies bounded structured classification without issuing any Android commands, recording raw guest data, or declaring runtime acceptance.

Before any original-suite retry, use the original source 4fd65289cdc4ae7fef9516e071abced544e22857 rather than silently replacing it with the expanded 51-case app. The original package lock is not the audited 30 December lock. The nine direct dependencies are unchanged; seven lock package records differ (tar, minimatch locations, brace-expansion, nonrecursive glob match). The audited lock and Expo tar adapter are verified on the newer candidate, not on the original source. A source-specific gate and build draft are now stored under `scripts/proposals/original-25-audited-lock-recovery/`, with an exact five-file materialization manifest. The source gate preserves 41 of 43 original pins and changes only the package and lock pins. The build draft pins the new gate, audited lock and adapter, adds hosted-runner, sanitized environment, explicit registry and engine checks, and requires a new build token. Neither draft was executed. Materialize only those five files in a separate reviewed original-source candidate; do not reuse the old build script unchanged. The previous APK and transient signer were not retained. Any future approved run must rebuild, re-audit, sign and statically inspect, verify a fresh digest, prove host and guest isolation, install once, and check the exact original 25-case result ledger. Only after successful prior evidence can the 51-case integrated candidate be considered for its own runtime acceptance.

## Limits

Root cause is unconfirmed. This handoff does not claim that the diagnostic code resolves the missing initial screen, or that any app is ready for production. No new work touching Supabase, balances, main, a physical phone or real money was authorized or initiated.
