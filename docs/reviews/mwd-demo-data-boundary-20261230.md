# Moneda Mundial 2.0 — DEMO data-boundary convergence (2026-12-30)

Status: source implementation only; validation, Android compilation and release are not authorized or performed in this revision.

Base: 55c94607fe44ec7b1deb528189e3092a5d377daa (draft/remittance-enumerable-boundary-20261229).

## Purpose
Converge the strict enumerable-own-data snapshot pattern from the separate synthetic financial review into the local candidate's remittance, Pay and Nexus input paths. Avoid accepting hidden/extra/symbol fields, ordinary accessor properties or unexpected object prototypes. Snapshot individual data descriptor values before validation. Reject custom, sparse or accessor-backed commitment arrays before allocation. This is a local data boundary, not a sandbox against arbitrary JavaScript proxies or compromised runtime code.

- Remittances: guard the quote inputs, recipient, draft, quote confirmation and acknowledgment envelopes/records. Disallow line breaks and other non-identifier characters in recipient codes. Malformed acknowledgment checks return false. Preserve exact local rate, amounts, review expiry and non-executable status.
- Pay: guard the transfer-intent envelope; malformed inputs return null. Preserve local alias and amount validation and the explicit non-submitted, non-executable, non-real-money state.
- Nexus: guard commitment, support request, consent and allocation envelopes; validate stored commitment/request records and dense arrays without evaluating ordinary getters. Preserve voluntary draft-only status, limits, currency, no reservations and no execution.
- Digital assets and MW Intelligence: no source modifications in this block; prior evidence is not automatically applicable to this changed candidate.

The exact-field contract intentionally rejects previously ignored extra metadata; callers must project their data to the documented input shape. The future offline source manifest and gate now cover 40 source files, 51 total pinned files, and the protected build records the helper's bytes. The existing 51-case Android plan is unchanged. Historical workflows and approval markers remain tied to their original revisions; the future-runtime launcher is deliberately not repinned or activated. A new runtime workflow and separate owner authorization for the exact new candidate are required later.

## Prepared validation (not executed)
`scripts/proposals/check-mwd-demo-data-boundary-20261230.draft.cjs` contains 16 synthetic cases using the exact 14 source blobs and an isolated VM. It is not imported by the application or registered as a CI workflow. Before invocation, obtain explicit owner authorization for this revision, verify external network isolation and file access limits, and use a disposable Node VM environment. A successful code commit is not a passed test.

Current turn: zero tests executed, zero APKs generated, zero external financial operations. No Supabase changes, no actual balances, no deployment, no main-branch change.
