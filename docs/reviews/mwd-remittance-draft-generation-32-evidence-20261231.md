# Owner-authorized isolated DEMO remittance regressions — 2026-12-31

**Result: 32/32 passed.** Orders 12/12, receipts 12/12, draft-generation regressions 8/8. All process exit codes 0. This records local shell execution evidence, not a GitHub Actions run or device result.

Source commit: `1c7c76354e3d1c4cda0cc779e5e8298221a61208`. Owner expressly authorized exactly these 32 synthetic cases, using no external network during execution and no Supabase, balances, APK or main-branch changes.

## Isolation and integrity

- All 12 transitive CommonJS fixture files were fetched before execution from the pinned commit and independently SHA-1 verified as exact Git blobs.
- Disposable Linux user, network, mount and PID namespaces. Network namespace was distinct; /proc/net/dev showed loopback only, and /proc/net/route and /proc/net/ipv6_route contained no external interface routes. No inherited sockets, clean environment.
- Node v24.24.0 permission mode allowed fixture-only file reads, disabled writes, child processes and workers. The preflight passed before the tests ran. No dependency installation. Temporary fixture directory removed on shell completion.
- Two earlier attempts stopped before any case ran because the environment did not expose /sys/class/net and did not permit netlink inspection via ip. The successful attempt used direct verified namespace and /proc evidence instead. No case was counted from either aborted attempt.

## Exact execution output

```text
PINNED_GIT_BLOBS_VERIFIED: 12
NETWORK_NAMESPACE: host=net:[4026532382] isolated=net:[4026532312]
ISOLATION_VERIFIED: distinct net/mount/PID namespaces; confirmed only loopback via /proc/net/dev; no external routes or inherited sockets
NODE_VERSION: v24.24.0
NODE_PERMISSIONS_VERIFIED: fixture-only read, no write, child process, or worker access
PASS 01: initial state is immutable and starts with untouched fictional USD 100
PASS 02: unapplied and invalid amounts cannot advance
PASS 03: apply amount atomically resets step and advances order identity
PASS 04: stale progression after changing preset is rejected
PASS 05: duplicate tap from same displayed step cannot skip confirmation
PASS 06: obsolete calculate action cannot apply a later edited amount
PASS 07: restore preserves original order identity and obsolete restore is ignored
PASS 08: scenario change rejects pending quote and invalidates older progression
PASS 09: terminal scenario does not progress past its modeled states
PASS 10: reset clears pending amount and invalidates prior actions without changing scenario
PASS 11: unrecognized preset and scenario are ignored
PASS 12: new order stops at the maximum supported revision
MWD_REM_ADVANCE_ATOMIC_SYNTHETIC_OK: 12/12 local DEMO cases
PASS 01: no receipt exists for an unconfirmed quote
PASS 02: save uses the current canonical order and never caller-supplied data
PASS 03: unapplied or invalid amount blocks save even if the order was confirmed
PASS 04: stale order revision cannot save a previous order
PASS 05: stale step cannot save a newer status on behalf of older UI
PASS 06: stale draft is rejected even when its new representation means the same amount
PASS 07: queued duplicate save cannot change the changed session and fresh duplicate is idempotent
PASS 08: a new lifecycle status extends the existing receipt without duplicating it
PASS 09: a new order preserves historical receipts and stale clear cannot erase a new receipt
PASS 10: stale remove cannot delete the updated receipt
PASS 11: fresh remove and clear remain local and a stale save cannot recreate a deleted receipt
PASS 12: language changes preserve receipt amounts and unsupported locale is rejected
MWD_REM_RECEIPT_ATOMIC_SYNTHETIC_OK: 12/12 local DEMO cases
PASS 01: queued advance cannot revive after an exact draft round trip
PASS 02: queued calculate cannot apply a later identical draft
PASS 03: queued restore cannot act after a draft round trip
PASS 04: old selection preset and reset cannot overwrite a later draft generation
PASS 05: consecutive text events captured before a render remain usable
PASS 06: old receipt save is stale after an edit followed by restoring the applied amount
PASS 07: receipt save rejects a round trip through an equivalent decimal representation
PASS 08: draft generation never wraps and a new order resets it safely
MWD_REM_DRAFT_GENERATION_SYNTHETIC_OK: 8/8 local DEMO cases
SUITE_EXIT_CODES: orders=0 receipts=0 new=0
```

## Input blob identities

| Path | Git blob SHA-1 |
|---|---|
| `scripts/proposals/check-mwd-remittance-interaction-state-20261230.manual.cjs` | `c13d3dcf4947ea3310097040642311e38c33b2d2` |
| `scripts/proposals/check-mwd-remittance-order-receipts-20261230.manual.cjs` | `a7b7c4a4915fcc10c9b6c0461827029f0e632e78` |
| `scripts/proposals/check-mwd-remittance-draft-generation-20261231.manual.cjs` | `87b3d5de3e0ec3d0cc65f8a593e9f8b8e568f483` |
| `scripts/proposals/mwd-remittance-interaction-state.manual.cjs` | `d7d85914b7fe56a83b958b1e572077eeab49a18b` |
| `scripts/proposals/mwd-remittance-order-receipts.manual.cjs` | `6bce10c08f4ac5ed6b79451d4f99afc8bb585ce4` |
| `scripts/proposals/mwd-tracking-decimal-quote.manual.cjs` | `4d01358c4c6353315ea1e9a1cbdb0734b8f31e07` |
| `scripts/proposals/mwd-remittance-tracking-view.manual.cjs` | `0337dfd1c6f17705cd0910c649fbeeed840aad92` |
| `scripts/proposals/mwd-remittance-receipt-session.manual.cjs` | `a5603443ca68d75caf1612bf47bdd3f7a8b7038a` |
| `scripts/proposals/mwd-remittance-fx-arithmetic.manual.cjs` | `9ba2a739cb998e8fb8c29760aa78e9892f45b54d` |
| `scripts/proposals/mwd-remittance-order-lifecycle.manual.cjs` | `f1ec40c6347eb18eee674945a703cf4b353184ac` |
| `scripts/proposals/mwd-remittance-fixture-snapshot.manual.cjs` | `8ae8e9eb147de4d08fb9c711ea94fa5829bef0db` |
| `scripts/proposals/mwd-parallel-financial-boundaries.manual.cjs` | `97cab40c0b85e3f62ca5807132eed60f5f60a762` |

## Limits

These results verify pure local synthetic reducers and their fixture logic, not JSX compilation, React component remounting, native UI behavior, Android installation or real-money readiness. The Android 25-case recovery remains blocked before installation; the separate 51-case integrated runtime is not accepted. No workflow activated, APK built, Supabase changed, real funds moved or main modified.
