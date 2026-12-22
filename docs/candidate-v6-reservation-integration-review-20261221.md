# V6 reservation integration review — 2026-12-21

Static review of server proposal revision 936851c9de52fc63434ec2e481cd539717e7c49c, scripts/proposals/demo-mwd-reservation-core.sql, blob db6c953fc7778074227892cb2bb7088620a075c7. No SQL executed.

## Observed safeguards
- Wallet constraint enforces 0 <= reserved_cents <= balance_cents.
- Private reservation table has unique (user_id,request_id), positive bounded integer amounts, MWD-only currency and constrained lifecycle; foreign key uses ON DELETE RESTRICT.
- Both private helpers lock the wallet first; reserve checks existing request amount, held aggregate reconciliation and available balance; release checks ownership, existing lifecycle, reconciliation, and expiry.
- Repeated reserve with matching request returns the existing ID. Repeated release of non-held reservation returns its existing status. A release does not credit the total balance: it reduces reserved cents only.
- Both helpers are SECURITY INVOKER with empty search_path, direct execute revoked from PUBLIC, anon and authenticated; private table RLS enabled and direct privileges revoked from those roles.

## Integration boundary
These private helpers are not the public mwd_pickup_create_demo, mwd_pickup_my_orders_demo or mwd_pickup_cancel_demo endpoints called by V6. The proposal expressly leaves existing USD-labelled pickup simulations untouched. No evidence in this file that the public endpoints use the private MWD reservations. Do not present these helpers as completed public withdrawal integration. No payout or provider dispatch is implemented here. The four previously cross-checked public signatures remain the only confirmed public signature matches in this review series.

## Required acceptance matrix (prepared; not run)
1. Same actor/request/amount replay returns original reservation without increasing reserved cents twice.
2. Conflicting amount with same actor/request is rejected without changes.
3. Parallel holds cannot exceed available funds; reserve versus transfer serializes correctly.
4. Wrong actor cannot read/cancel another reservation; direct private-helper invocation denied.
5. Repeated cancellation releases reserved cents once, total unchanged.
6. Early expiry rejected; authorized expiry after deadline releases once.
7. Existing aggregate mismatch prevents new hold/release; preserve discrepancy for reconciliation.
8. Failed public order creation or cancellation rolls back order and reservation together.
9. Expiry worker and recovery after interruption preserve ledger invariants.
10. No real payout route, provider call or real-money credit; isolate all fixtures.

The public wrapper signatures, grants, actor/session derivation and actual wiring to reserve/release remain unresolved. The receipt release gate in docs/verification/demo-receipt-hosted-release-gate.sql is a separate proposal, not executed. The existing Android V6 binary remains offline. Fresh financial regression, server inspection and physical installation require their respective approvals. No changes to Supabase, balances, main or installed application.
