# Remittance atomicity regression evidence — 2026-12-30

**Result: 24/24 passed; both process exit codes 0.**  
Scope: the explicitly authorized two manual, synthetic, in-memory Node.js suites, each checked out as an exact set of Git blobs from its original pinned commit. This is local execution evidence recorded from the shell output, not a GitHub Actions run or Android device result.

- Orders: `a602d9e36023d9f3a99fc646def4441e8ce6420d`, 12/12.
- Receipts: `b0ee848752dd257be713e5ab382c441886312181`, 12/12.
- Node.js v24.24.0. A new user/network/mount/PID namespace had a distinct network namespace, only loopback, no external IPv4/IPv6 routes, and a clean inherited environment.
- Node permission mode allowed reading only the corresponding temporary fixture directory, with no file-write or child-process permission; the permission preflight passed.
- Every Git blob SHA-1 was checked locally before execution. Temporary copies were removed after the run. No package installation, network access during tests, Supabase access, real balance modification, APK build, Android installation, publication or main-branch change.
- A preliminary alternative using bubblewrap was not usable on this host; the successful run used the verified private Linux namespace instead.

## Execution output

```text
PINNED orders: 6 Git blobs verified
PINNED receipts: 10 Git blobs verified
ISOLATION VERIFIED: host net:[4026532385] / private net:[4026532315]; loopback only; no external routes; clean environment.
NODE READ-ONLY PERMISSIONS VERIFIED: orders
NODE READ-ONLY PERMISSIONS VERIFIED: receipts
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
SUITE EXIT CODES orders=0 receipts=0
```

## Exact input blobs

### orders — a602d9e36023d9f3a99fc646def4441e8ce6420d

| File | Git blob SHA |
|---|---|
| `scripts/proposals/check-mwd-remittance-interaction-state-20261230.manual.cjs` | `d900d59b10ed72f135e0a153a23a9868c8f7d559` |
| `scripts/proposals/mwd-parallel-financial-boundaries.manual.cjs` | `97cab40c0b85e3f62ca5807132eed60f5f60a762` |
| `scripts/proposals/mwd-remittance-fixture-snapshot.manual.cjs` | `8ae8e9eb147de4d08fb9c711ea94fa5829bef0db` |
| `scripts/proposals/mwd-remittance-fx-arithmetic.manual.cjs` | `9ba2a739cb998e8fb8c29760aa78e9892f45b54d` |
| `scripts/proposals/mwd-remittance-interaction-state.manual.cjs` | `042f1b73ef75035b33a2fb8420808694fd298fe6` |
| `scripts/proposals/mwd-tracking-decimal-quote.manual.cjs` | `4d01358c4c6353315ea1e9a1cbdb0734b8f31e07` |

### receipts — b0ee848752dd257be713e5ab382c441886312181

| File | Git blob SHA |
|---|---|
| `scripts/proposals/check-mwd-remittance-order-receipts-20261230.manual.cjs` | `743d022ae44137aa805fef4fd95ff869d5116495` |
| `scripts/proposals/mwd-parallel-financial-boundaries.manual.cjs` | `97cab40c0b85e3f62ca5807132eed60f5f60a762` |
| `scripts/proposals/mwd-remittance-fixture-snapshot.manual.cjs` | `8ae8e9eb147de4d08fb9c711ea94fa5829bef0db` |
| `scripts/proposals/mwd-remittance-fx-arithmetic.manual.cjs` | `9ba2a739cb998e8fb8c29760aa78e9892f45b54d` |
| `scripts/proposals/mwd-remittance-interaction-state.manual.cjs` | `042f1b73ef75035b33a2fb8420808694fd298fe6` |
| `scripts/proposals/mwd-remittance-order-lifecycle.manual.cjs` | `f1ec40c6347eb18eee674945a703cf4b353184ac` |
| `scripts/proposals/mwd-remittance-order-receipts.manual.cjs` | `f911622c1ddaa4e087b5294d8b54471ee516a090` |
| `scripts/proposals/mwd-remittance-receipt-session.manual.cjs` | `a5603443ca68d75caf1612bf47bdd3f7a8b7038a` |
| `scripts/proposals/mwd-remittance-tracking-view.manual.cjs` | `0337dfd1c6f17705cd0910c649fbeeed840aad92` |
| `scripts/proposals/mwd-tracking-decimal-quote.manual.cjs` | `4d01358c4c6353315ea1e9a1cbdb0734b8f31e07` |

## Limits

Passing pure reducer tests does not prove JSX/bundler compilation, native accessibility, rendering, physical device behavior or financial production readiness. The prior authorized Android block stopped before installation with error 137 from UI automation and remains a separate blocker. This evidence does not modify or accept the frozen Android candidates or approve the pending empty-emulator diagnostic.
