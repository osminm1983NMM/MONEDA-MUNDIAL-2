# Owner-authorized isolated validation results — 2026-12-24

The owner explicitly authorized execution of the 78 isolated tests without modifying Supabase, balances, main or the installed app. Six approval markers were committed to their respective draft branches; no build or emulator approval was created.

| Block | Approval commit | Run | Test job | Tests | Pass | Fail |
|---|---|---:|---:|---:|---:|---:|
| Refund | bbf48c19cae5c51051c7a96d893e81ef63474f85 | 51598003774 | 159479451089 | 12 | 12 | 0 |
| Digital scenarios | 8b3fd631138bd2fc3aaf2bb2088f0b3acf039c22 | 51598010450 | 159479472816 | 16 | 16 | 0 |
| FX arithmetic | aee2e4d7ea27a05f1d23c452711a345b3b0065db | 51598015652 | 159479490475 | 14 | 14 | 0 |
| Quote history | 3ed29f7f2306c5be7a0eec6fc788e12dc56b5d82 | 51598023039 | 159479515306 | 12 | 12 | 0 |
| FX batch | fa52d0df82ccc19289e8ea4a9801711ff888e072 | 51598028852 | 159479534305 | 12 | 12 | 0 |
| Integrated display logic | d8e36d6aee1599ce346d5a06c9e94afc22d15fc9 | 51598036222 | 159479559120 | 12 | 12 | 0 |
| Total | | | | 78 | 78 | 0 |

All six test jobs completed with success. Each retrieved TAP summary showed zero failed, cancelled, skipped and todo cases. Additional refund source-integrity job 159479451585 succeeded (28 frozen inputs matched). Job log timestamps approximately 13:48:07–13:48:18 UTC. Run evidence: https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/ followed by each listed run ID.

The integrated display workflow checked JSX hashes but did not render JSX. These are synthetic, isolated checks only, not production validation, reserve proof, rate verification, payment verification or Android acceptance. No APK built or installed, no real payment or database operations, and no main-branch changes made in this intervention. Next gate: separately authorized protected internal APK compilation, signing and inspection for the frozen integrated source c73178c46383064a19448a3cea8822274f9726dd, using the verified integrated validation run 51598036222 and triggering commit d8e36d6aee1599ce346d5a06c9e94afc22d15fc9. Emulator access remains unresolved and separate runtime authorization is required.
