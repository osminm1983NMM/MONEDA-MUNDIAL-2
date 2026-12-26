# Integrated draft — accessible remittance and synthetic reconciliation review

## Scope
Separate draft from accessibility commit baaf32c2af9095af6743231c28b670fe8b4879da, whose candidate base was 682951d52e6a3ccc03c4b4b4ab69b1343e70e6a3. It is NOT the frozen APK under the authorized software-emulator run 51877206717. No merge, compilation or tests of this integrated draft performed.

## Implementation
- Carries the identical generated-scenario accounting module (02d9e0a42f27c9aeaa2bf85689c94ea644a4d11d) and its six unexecuted cases (96a3247784a5b8b8a65018dbb0e08db4ff189b51) from draft/mwd-remittance-reconciliation-preview-20261225.
- Source-read comparison: the fixture snapshot, lifecycle, full reconciliation and exact decimal quote dependency blobs match between frozen source and the reconciliation proposal. This is not a functional test.
- Accessible controls, bilingual headings, IDs and selected states preserved. Distinct cancellation before confirmation and after confirmation.
- New read-only accounting card displays fictional USD funding, USD refund, USD net and historical gross HNL payout separately. No FX cross-currency sum. Explicitly distinguishes a USD full-charge example refund from recovery of HNL.
- The card fails closed on unsafe flags or malformed minor-unit amounts. On preview failure the ordinary synthetic quote remains visible with an unmistakable accounting-blocked message; no actual transaction or settlement evidence is asserted. Local receipts remain quote/status only and cannot prove funding, payout or refund.
- The independent stable and variable asset previews remain independent and unchanged from the accessibility branch.

## Pending acceptance
The carried six synthetic accounting cases have not been executed. In addition to them, separately validate the new accessibility UI, before/after-confirmation cancellation paths, display of separate currencies, failure message when accounting is unavailable, warning about historical HNL payout after refund, and receipt evidence boundary. Re-pin all required sources before any protected rebuild.

## Boundaries
No Supabase, real funds, balances, main, installed app, frozen candidate, or existing test workflow changes. Neither this draft nor the software-run results (even if successful) establish legal compliance, production financial correctness, bank/provider evidence, refund policy, reserves, recovery, or release readiness.
