# Coordinated financial validation checkpoint — 2026-12-24

Source review only. No approval markers created, tests launched, APK compiled, database accessed or device changed.

## Independent validation blocks

| Block | Branch | Frozen checkout | Workflow blob | Expected cases |
|---|---|---|---|---:|
| Refund disclosure | draft/mwd-refund-disclosure-20261224 | d1ccc29e7d8eec78ed3598db4ae57ebaab5a5a86 | 12f45dd4d5d13f8edf4502ea213c05e1520c6f17 | 12 |
| Digital scenarios | draft/mwd-digital-scenario-sequences-20261224 | 6f3d53f3c52bd0eb09780ad50c8c1077b1534613 | 3d7c5c045cd8a84a81c47d05f6aeef588f7b7d8e | 16 |
| USD–HNL quote arithmetic | draft/mwd-remittance-fx-arithmetic-20261224 | 55509e28a1e4ac576448ef2d700087c6aabb40c8 | 25fc791d9d20c0a6f92994ab9bcdd315f94a7d2d | 14 |
| Quote-to-order history | draft/mwd-remittance-fx-arithmetic-20261224 | be5c914c99564a0a87433568657ea1b37f11812b | f0578cbe64e9a123a6bd581c2045ecca85918ba2 | 12 |

Refund candidate source: 8a367f713bf7989d0cb5b41e826b772c88642d48. The refund matrix verifies its 28 inputs in both jobs. The other workflows check 6, 4 and 6 inputs respectively. The sum of per-block input lists is 44; it is not a count of unique files, nor total invocations (the refund matrix repeats its list). The 54 expected test cases are not yet passing results.

## Execution and acceptance

- Only after explicit owner authorization for these four blocks, confirm branch tips and workflow blobs again and use their separate exact approval-marker contracts. No activation or approval files are part of this checkpoint.
- Execute independently, with no KVM dependency, on the isolated environments specified by each workflow. Do not reuse or infer success from older runs.
- Record each triggering commit, workflow run ID, job conclusion and TAP totals. Require the expected number of tests and passes, zero failures, skips, cancellations or TODOs, and successful integrity/isolation checks. Where a workflow does not enforce every total explicitly, inspect its actual TAP output before accepting.
- Treat blocked, missing or incomplete results as non-passing. Do not merge or change frozen input revisions to conceal failures. Stop and report the affected block; unrelated blocks need not be blocked.
- Do not interpret synthetic results as verified reserves, live FX, actual settlement, actual beneficiary payout, provider integration, or production readiness.
- Once the refund block succeeds, separate approval is still required for internal APK build. Digital and FX experiments are not currently part of that frozen APK. The 23 UI labels require runtime review on a separately authorized disposable emulator; KVM access remains unresolved.

Observed branch tips during this review: refund 24f44a92024f1d5e2f475db319e82dd844c1db03; digital 63ec819ef27d53fe949b107323dc4d719f9cad16; FX/order 247b863a613df0617ad5655f5f824382aa796afa. Most recent observed run 51501901787 is an older successful internal APK build, not evidence for these four validation blocks.

No changes to main, Supabase, balances, installed application or production systems.
