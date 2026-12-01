# SQLite portfolio regression — 2026-12-01

Executed in isolated local Node.js v22.16.0 environment. Repository files recovered through GitHub connector because direct GitHub DNS access was unavailable. All seven recovered files were checked against exact Git blob hashes before use:

- financial-sandbox/digital-coin-ledger.cjs: 78e7a9f46574e0562191e156792dc91e3189eeb0
- financial-sandbox/digital-coin-swap-projection.cjs: 0275d6b1b48525f6e8cce38f5bd1db80df946396
- financial-sandbox/digital-coin-reconciliation.cjs: 5e4957d7828fd2c8dcfe4f84e38e5698001cb6a8
- financial-sandbox/digital-coin-pricing.cjs: f15982a1b67c749dcc146aec24c81948a8556853
- financial-sandbox/digital-reserve-projection.cjs: 181488841fce2a57b2024bcae382b451f7789e52
- financial-sandbox/coin-unit-projection.cjs: 774284c1038bc480e6d6ffbee28d23c484900f45
- tests/financial/digital-coin-portfolio.test.cjs: 459004affc042381a3c1989d7bad3220146c4c04

Corrected portfolio module git blob independently confirmed: 3b1d91ec52465b2738f71672321f6e324a415075.

Executed `node --test tests/financial/digital-coin-portfolio.test.cjs`. TAP: 5 passed, 0 failed, 0 skipped, 0 cancelled; duration 171.884739 ms. Four cases use disposable SQLite ledger fixtures; the fifth uses malformed synthetic snapshot fixtures. Coverage includes owner isolation, cancellation and replay idempotency, denial of invalid actors and production, pending redemption accounting, malformed balances and duplicate owner rejection. Node reported its SQLite experimental-feature warning; no failed tests.

This is a focused local regression, not a full repository run, production ledger test, hosted PostgreSQL backup/restore, or physical device acceptance. No new APK, main merge, hosted database mutation or paid resource.
