# Independent source-integrity review — 2026-12-24

Follow-up to mwd-five-gate-acceptance-20261224.md. GitHub file metadata was retrieved from each exact frozen commit, and returned blob SHAs compared with the corresponding validation manifest. No functional tests or build were executed.

| Block | Frozen source revision | Expected references | Matching | Mismatches |
|---|---|---:|---:|---:|
| Refund disclosure candidate | 8a367f713bf7989d0cb5b41e826b772c88642d48 | 28 | 28 | 0 |
| Digital scenarios | 6f3d53f3c52bd0eb09780ad50c8c1077b1534613 | 6 | 6 | 0 |
| FX arithmetic | 55509e28a1e4ac576448ef2d700087c6aabb40c8 | 4 | 4 | 0 |
| Quoted order | be5c914c99564a0a87433568657ea1b37f11812b | 6 | 6 | 0 |
| FX batch | 65de0bc796432b924a6f4ce37198ab880cd10f10 | 13 | 13 | 0 |
| Total | — | 57 | 57 | 0 |

The refund verifier was separately retrieved from d1ccc29e7d8eec78ed3598db4ae57ebaab5a5a86 and its returned blob SHA matched 1f3d0be503feab07c1a7b84db7ce3d95bca4814a. Including that verifier, 58 reference comparisons matched. Counts are per-block references, not unique files. The refund manifest was reviewed in three batches of 12, 12 and 4 references.

This verifies agreement of GitHub metadata with the reviewed pinned references, not an independent local recomputation of every blob hash, nor the success of the validation workflows. All runtime integrity, isolation and exact TAP-result gates remain mandatory. The 66 synthetic test cases still require explicit authorization and successful execution. No approval markers were created; no main, Supabase, balances, installed app or device configuration changes were made. Android KVM readiness remains separate and unresolved.

This informational record does not trigger any of the five validation workflows.
