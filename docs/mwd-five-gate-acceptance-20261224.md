# Consolidated isolated financial acceptance — 2026-12-24

Status: source and configuration review only. No tests, build, approval markers, database operations or device access authorized or performed by this checkpoint. This supplements the earlier 54-case checkpoint with 12 FX batch cases.

## Five independent gates

| Block | Branch | Frozen checkout | Workflow blob | Expected cases |
|---|---|---|---|---:|
| Refund disclosure | draft/mwd-refund-disclosure-20261224 | d1ccc29e7d8eec78ed3598db4ae57ebaab5a5a86 | 5fd4e5d7226e257445040275f04bcc8168ebea15 | 12 |
| Digital scenarios | draft/mwd-digital-scenario-sequences-20261224 | 6f3d53f3c52bd0eb09780ad50c8c1077b1534613 | b8877e5a713be2515edc2be9eab4838f308fd8ed | 16 |
| USD–HNL FX arithmetic | draft/mwd-remittance-fx-arithmetic-20261224 | 55509e28a1e4ac576448ef2d700087c6aabb40c8 | 8391ef7ca0d3e73c1dcda78fb80a822ce3729f2d | 14 |
| Quote-to-order history | draft/mwd-remittance-fx-arithmetic-20261224 | be5c914c99564a0a87433568657ea1b37f11812b | 592c7b3ea1ffc36c1438e550c9724a5ec147c4be | 12 |
| FX batch reconciliation | draft/mwd-fx-batch-validation-20261224 | 65de0bc796432b924a6f4ce37198ab880cd10f10 | a0a245e0376b07fce0cdcaf15cd39647890f59ac | 12 |

Total: 66 expected test cases, not 66 successful results. Refund additionally requires a successful source-integrity matrix job. The five workflow files were retrieved and their expected TAP totals, frozen checkout references, approval paths and network-isolation commands reviewed. All five authorization paths returned HTTP 404 on the corresponding branch; no markers were created. The complete cross-block independent re-fetch of every pinned input was not completed because of the connector call limit. The individual workflow integrity checks remain mandatory.

## Execution boundary

- Require explicit owner approval of the five named synthetic blocks. Do not interpret a general request to continue development as test approval.
- Immediately before authorized activation, re-fetch each branch's workflow and confirm the blob matches this table; stop any affected gate on drift. Verify the marker contract from the workflow itself. Do not change frozen source or weaken its safeguards.
- The FX arithmetic and quote-to-order gates share a branch. Keep their approval files distinct and verify triggering commits and workflow identities independently. A successful result in either gate does not establish the other.
- Keep the batch gate on its own branch. All gates are independent of the Android emulator. Require successful isolation and input-integrity checks, exact expected tests/passes, zero failures, cancellations, skips or TODOs, and successful job conclusions. Missing or blocked evidence is not a pass.
- Record each gate's workflow run URL, triggering commit, frozen revision, job conclusion and TAP totals. Do not sum old or unrelated runs into the 66-case result.
- Synthetic full-charge refund and FX assumptions are not actual refund policies, live quotations, confirmed provider payouts or verified reserves. No production readiness is inferred.
- APK compilation and emulator acceptance remain separately authorized gates. KVM access is unresolved; do not bypass host access restrictions. No modification of main, Supabase, live balances, installed applications or production systems.

This document is informational only and does not match any approval-file trigger path.
