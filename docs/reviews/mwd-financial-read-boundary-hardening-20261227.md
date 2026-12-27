# Synthetic remittance server read-boundary hardening — 2026-12-27

Separate successor of `candidate/financial-server-20261216`. Source-only proposal, not merged, deployed, or connected to Supabase. No APK or functional checks executed.

## Implemented

- `financial-sandbox/order-status-contract.cjs` — exact enumerable own data fields, plain record prototype, canonical nonzero lowercase UUID, bounded decimal strings, strict ISO timestamp and fail-closed exception handling. Preserve USD funding and HNL destination amounts and existing state list.
- `financial-sandbox/identity-financial-wire-contract.draft.cjs` — exact enumerable record fields and 36-character correlation/resource IDs.
- `scripts/proposals/identity-financial-read.draft.cjs` — exact enumerable authorization binding/envelope fields; reject empty/non-ASCII and noncanonical JSON before validating scope, owner and resource version. The existing fixture stores produce JSON.stringify text. Authorization is rechecked before releasing the projection.

These are local synthetic read controls only. They do not implement real identity verification, funding, payout, provider settlement, durable authorization or production atomicity. No changes to real financial operations, balances or hosting.

## Proposed isolated regression scope

Validate the existing canonical wallet/coin/remittance/conversion examples and denied reads; malformed UUID, nil ID, unexpected symbol/nonenumerable/accessor property, non-plain object, duplicate JSON key, escaped alternate text, whitespace and excessive envelope, wrong owner and resource version, malformed amounts, inconsistent USD total, malformed ISO timestamp, expired/revoked session and grant. Maintain the old valid semantics and verify that no private data is returned for a denied or malformed read.

Only syntax parsing was performed for the modified modules. A separate owner-authorized regression and integration review are needed before any promotion.
