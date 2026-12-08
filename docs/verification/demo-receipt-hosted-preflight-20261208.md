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

## Consolidation of review branch — 2026-12-08

- Review changes only: [NULL session and request guards](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/commit/83186cb8782299f47e3800a4bd21a42e3a826898), [post-lock authorization and input bounds](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/commit/106441654a152f77bbe1ef35a7ad3dac58df83ef), [nine read-only catalogue gates](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/commit/04fb84622b2d701088d697adfd4c8b9147f2cf52), [participant validation](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/commit/9b015c38f441dab74e07b8b3e7b67a32c29e0d34), [prepared NULL-session regression](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/commit/6ece6fba168f2f3ed1332e9ab96be60fb30ae69f).
- The second authorization call after the request lock is defense in depth, not proof of fresh visibility: the existing session helper is STABLE and uses statement_timestamp(). A session revoked or expiring while a statement waits may still be visible under its original snapshot. Do not claim concurrent revocation protection. A separate design review and explicitly authorized isolated concurrency rehearsal are required before release.
- The [manual workflow](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/commit/c29e96f22e152535e94670704b6ca6a5c5dcf54d) accepts only the two named branches, exact SHA and explicit synthetic authorization; it checks that both new tables, the v2 RPC and fixture operations are absent after rollback. No dispatch performed. Confirm GitHub workflow availability before running; do not merge to main merely to enable dispatch.
- The frozen Android candidate remains unchanged. The recorded verified ZIP 15805906747 expires 2026-12-11 03:28:50 UTC (December 10, 22:28:50 EST); preserve the exact verified artifact privately before expiry if not already retained. Do not rebuild solely for this review or install without approval. [Android evidence](../ANDROID-LAB-ACCEPTANCE.md).
- Private recovery remains blocked: previous partial restoration and encrypted-copy evidence do not certify the current full backup, managed schemas, permissions or functional authentication. No local workstation or private archive access from this review branch. Preserve originals and defer operational work to the authorized private station.

No tests run, no hosted SQL executed, no merge or release authorization. The candidate remains disabled; real payments remain prohibited.
