# Moneda Mundial 2.0 — bound offline receipt history (2026-12-30)

Source-only continuation of 54dd9b87f14910af67f7b3393c3162568ded33d0 on the same integrated draft branch.

## Implementation
- The candidate now saves a local receipt from the exact synthetic order and its displayed tracking view, not from the view alone. Rebuild the validated lifecycle, require the same canonical tracking quote (no independent hard-coded commission or exchange rate), compare every displayed tracking field and save a bounded immutable copy of the order.
- Store unique event history, after lifecycle validation of replay identity. Identical event replays do not add a second saved event. Updating a receipt requires the prior order identity, beneficiary reference, creation time, quote and event sequence to remain an exact prefix of the new order. A different earlier event, stale state, incompatible amount or altered view is rejected without replacing the existing receipt.
- Ordinary JSON-like enumerable data only; reject malformed/hidden/accessor data and duplicate/mixed session records. Revalidate stored order histories before subsequent local receipt changes. The older view-only receipt API remains for historical synthetic fixtures; it cannot replace a bound receipt and is not called by this candidate.
- Enforce canonical synthetic identifiers in the lifecycle (no newline or other non-identifier character). The same screen shows how many fictitious events are linked. The existing receipt limit (20), language selection, filtering, removal, no automatic eviction and no-real-money warnings are unchanged.

This is generated scenario history, not independent provider evidence, a transaction, a financial receipt, real consent or a security sandbox for arbitrary JavaScript proxies. Records exist only in memory.

## Validation boundary
The integrated candidate continues to pin 41 source files and 52 total inputs, with the receipt dependency graph and protected build gate updated. The earlier unexecuted 12-case tracking/review proposal now pins the updated order lifecycle. The existing 51-case Android plan remains unchanged and unexecuted for this revision.

The inactive proposal `scripts/proposals/check-mwd-bound-receipts-20261230.draft.cjs` prepares 14 cases using the exact seven-source receipt dependency closure: new/save/duplicate, valid append, stale/revised history, replay, mismatched view, getter rejection, quoted/terminal order boundaries, legacy separation, capacity, identifier and removal. It is not imported into the app or registered as CI. Run only after separate owner approval and verified disposable isolation.

This turn: zero tests executed, zero APKs built, no Supabase, real balance, main branch, deployment, signing key or device modifications.
