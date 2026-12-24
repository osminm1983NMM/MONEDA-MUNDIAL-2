# Transparent quote runtime acceptance — draft
Source revision 128c93c4c61e84a4948fa94a81b17e1e4ae36e13; UI blob bbdf938a884fbc086e4d67092c84de0222d11d1d.
Do not reuse prior APK or prior UI acceptance as evidence for this variant.

| Input | Principal USD | Fee USD | Total USD | Destination HNL |
|---|---:|---:|---:|---:|
| 100.00 | 100.00 | 2.00 | 102.00 | 2500.00 |
| 1.01 | 1.01 | 2.00 | 3.01 | 25.25 |
| 1.001 | hidden | hidden | hidden | hidden |
| 2 | 2.00 | 2.00 | 4.00 | 50.00 |
| 1000.00 | 1000.00 | 2.00 | 1002.00 | 25000.00 |
| restart | 100.00 | 2.00 | 102.00 | 2500.00 |

Valid scenarios must display exactly "Tasa ficticia: 1 USD = 25 HNL". Invalid scenario must hide rate and amounts. Preserve historical labels and both digital panels unchanged. Verify no payment controls, real funds, or network operations. Inspect screenshots for readability and clipping; check keyboard input, recovery and accessibility announcements. Existing six-phase evidence reviewer does not establish this new rate requirement; prepare a separate version before runtime approval. No tests or builds performed. Existing 20 tests blocked by isolation; emulator licensing unresolved. No changes to production, permissions or installed app.
