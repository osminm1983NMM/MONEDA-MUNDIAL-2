# Focused wallet integration gate — 2026-12-01

Actual local Node.js v22.16.0 execution: `node --test tests/financial/*.test.cjs` in a workspace containing the eleven financial modules and nine portfolio test files. 48 passed, 0 failed, 0 cancelled, 0 skipped. All twenty local blob hashes were checked against previously retrieved GitHub blob IDs. This is the focused portfolio suite only, not a full repository run.

Negative control: same five contract boundary tests in a separate temporary workspace against the original portfolio module (Git blob 9a7ad30170896a2eeff83fe41d2a632f600d4600, checked against original candidate). Result: two passed and three failed (duplicate quote, zero Digital, zero Coin). Corrected module blob 3b1d91ec52465b2738f71672321f6e324a415075: all five passed. This demonstrates the regression tests discriminate the fix from the original.

GitHub comparison with build/lab-final-privacy-candidate-20261130 at e2b33f8aa9ab36eb2fb31730a312563c9bc59600, before this evidence commit: 10 ahead, 0 behind. One runtime module modified, five test files and four evidence documents added. No Android source or database migration changed in this branch comparison.

Focused local gate passed. Full repository integration/CI still required before promotion; do not merge main or replace the verified APK on the basis of this focused gate. Hosted PostgreSQL backup and isolated restore, connected environment acceptance and physical Android acceptance remain open. No hosted database writes, new APK or paid resources in this verification.
