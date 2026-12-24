# Coordinated financial validation checkpoint — 2026-12-24

Source review only. No approval markers created, tests launched, APK compiled, database accessed or device changed.

## Independent validation blocks

| Block | Branch | Frozen checkout | Workflow blob | Expected cases |
|---|---|---|---|---:|
| Refund disclosure | draft/mwd-refund-disclosure-20261224 | d1ccc29e7d8eec78ed3598db4ae57ebaab5a5a86 | 5fd4e5d7226e257445040275f04bcc8168ebea15 | 12 |
| Digital scenarios | draft/mwd-digital-scenario-sequences-20261224 | 6f3d53f3c52bd0eb09780ad50c8c1077b1534613 | b8877e5a713be2515edc2be9eab4838f308fd8ed | 16 |
| USD–HNL quote arithmetic | draft/mwd-remittance-fx-arithmetic-20261224 | 55509e28a1e4ac576448ef2d700087c6aabb40c8 | 8391ef7ca0d3e73c1dcda78fb80a822ce3729f2d | 14 |
| Quote-to-order history | draft/mwd-remittance-fx-arithmetic-20261224 | be5c914c99564a0a87433568657ea1b37f11812b | 592c7b3ea1ffc36c1438e550c9724a5ec147c4be | 12 |

Refund candidate source: 8a367f713bf7989d0cb5b41e826b772c88642d48. The refund matrix verifies its 28 inputs in both jobs. The other workflows check 6, 4 and 6 inputs respectively. The sum of per-block input lists is 44; it is not a count of unique files, nor total invocations (the refund matrix repeats its list). The 54 expected test cases are not yet passing results.

## Execution and acceptance

- Only after explicit owner authorization for these four blocks, confirm branch tips and workflow blobs again and use their separate exact approval-marker contracts. No activation or approval files are part of this checkpoint.
- Execute independently, with no KVM dependency, on the isolated environments specified by each workflow. Do not reuse or infer success from older runs.
- Record each triggering commit, workflow run ID, job conclusion and TAP totals. Require the expected number of tests and passes, zero failures, skips, cancellations or TODOs, and successful integrity/isolation checks. All four workflows now explicitly enforce these totals; inspect actual TAP output and run identity before accepting.
- Treat blocked, missing or incomplete results as non-passing. Do not merge or change frozen input revisions to conceal failures. Stop and report the affected block; unrelated blocks need not be blocked.
- Do not interpret synthetic results as verified reserves, live FX, actual settlement, actual beneficiary payout, provider integration, or production readiness.
- Once the refund block succeeds, separate approval is still required for internal APK build. Digital and FX experiments are not currently part of that frozen APK. The 23 UI labels require runtime review on a separately authorized disposable emulator; KVM access remains unresolved.

Observed branch tips during this review: refund 24f44a92024f1d5e2f475db319e82dd844c1db03; digital 63ec819ef27d53fe949b107323dc4d719f9cad16; FX/order 247b863a613df0617ad5655f5f824382aa796afa. Most recent observed run 51501901787 is an older successful internal APK build, not evidence for these four validation blocks.

No changes to main, Supabase, balances, installed application or production systems.

Updated acceptance gates: refund fcd8b7cb928e789dc6a8e0c5179fd4a792b8c268; digital 5e855cb6e9e990d5fba2cbc139893c5d80b97927; FX/order b3003915fab01db05911b72bfec72a10a8b7919c. The frozen checkout revisions remain unchanged. The APK draft at 000de368ef6b9386808e030ea44ba5da0bc80123 requires the updated refund workflow blob. No new runs triggered.
