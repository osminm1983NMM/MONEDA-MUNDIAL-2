# DEMO receipt history: hosted preflight — 2026-12-08

Read-only hosted catalogue and aggregate inspection: 32 operations, 3 already-paid payment requests, 0 pending payment requests, 0 routes with real payments enabled. Settlement-link table, legacy-unverified table and v2 receipt RPC absent. No user records or secrets exported.

Existing isolated candidate: [merchant receipt SQL](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/blob/dev/receipt-history-contract-20261129/database/replay/merchant-receipt-live-session-candidate.sql). It explicitly requires disposable PostgreSQL; do not run it on the hosted database.

Decision: preserve all three historical paid requests as unverified until evidence establishes payer-to-operation linkage. Never infer a verified receipt from matching reference, amount and merchant alone. Keep DEMO_RECEIPT_HISTORY_ENABLED=false and keep real money disabled.

Hosted release prerequisites:
- Review a separate hosted migration, including atomic payment settlement link creation, transaction locks, exact legacy ID snapshot, foreign keys, RLS and revocation of direct access.
- Confirm rollback and compatibility with old clients; validate live-session and participant checks.
- Obtain evidence from isolated concurrency and duplicate-retry scenarios before hosted deployment; do not enable Android feature before hosted API and runtime acceptance.
- Retain historical transactions and balances; no deletion or synthetic historical settlement links.

Status: blocked for activation, not a claim of functional or release acceptance. No hosted migration or physical test performed in this block.
