# SDK 54 dependency repair — reviewed integration checkpoint
Date: 2026-12-07. DEMO only. This document does not authorize APK compilation, release or production changes.

## Verified evidence
- Candidate source: 81ec5f8e52a27829a141572bbc963eb2ba89149f.
- Resolution: run 47912022451, artifact 16101746857, SHA-256 a5a9db808f80982013612a8ca26dfa5d67f8ce115631a37d42665dca0267eb97.
- Compatibility: run 47914907212, revision f7761dcc9ba4b8d0d6838a6e8c30ac35345fae18, artifact 16102772379, SHA-256 657959f994beb72b7799a32b7ad1b5a376d9ecff7af64d27520bebe6e602f113. Archive independently downloaded and digest matched; installation with scripts disabled, fresh audit, Expo alignment and Android JavaScript export passed.
- Both artifacts expire 2026-12-14. Preserve exact reviewed dependency files in version control before relying on long-term builds.
- Native prebuild run 47915185557 generated the Android project and correct package, but package.json byte check failed after Expo rewrote it. Correction 57a12d0efc69a10b2980598e546b31e4e3e54155 allows only exact platform-script normalization, restores the original bytes and rejects all other changes. Run [47915406087](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47915406087) completed successfully on revision `57a12d0efc69a10b2980598e546b31e4e3e54155`. Logs confirm audit total 0, Expo alignment, Android export, native generation, permitted platform-script normalization, and both manifest digests intact. Native evidence artifact `16103191610`, GitHub-reported SHA-256 `558bde12676c7f38c0da2a501267a69b159806821cf9fc4901af1f23af988082`, expires 2026-12-14; this entry does not claim a new independent archive download.

## Exact dependency identity
| Path | SHA-256 | Git blob SHA-1 |
| --- | --- | --- |
| package.json | 89b0e15d486bd490f68c9d0e1819714ef46aa48057430ad823eebd947b9befc7 | 3ace6ba9e3fddb7744f4253dac40920daa47df0a |
| package-lock.json | 40ee8c45d7abaf48981bd3cea272bbba872014611e134e01ae2a8a961e0ced60 | 62a2024a1937be6243c710814c0b965813f594d7 |

SDK 54 retains existing direct dependency declarations. Changes affect overrides for cross-spawn 7.1.1, minimatch 11.0.10, and glob 14.0.6. Global glob override is a major compatibility risk for older callers, not a general recommendation. Successful export alone does not prove native/runtime compatibility.

## Candidate integration requirements
1. Require successful native preparation on the exact proposal; investigate unexpected changes rather than weakening gates.
2. Commit the exact audited package.json and package-lock.json bytes, independently checking both digests and blobs.
3. Update only their two expected hashes in tests/financial/android-boundary.test.cjs; keep inventory, negative checks and frozen source hashes intact.
4. Extend the manual workflow's exact change allowlist by package.json and package-lock.json only (and any separately reviewed new helper if necessary). Update all four old SHA-256 references for the lock in preflight, APK build, artifact verification and final delivery verifier. Preserve zero-audit requirement.
5. Align install commands with the validated no-lifecycle-script path; separately verify native build requirements rather than enabling arbitrary scripts.
6. Apply the reviewed prebuild normalization check, restore original package bytes and recheck both digests before Gradle. Keep pinned Expo/tar adapter checks.
7. Require explicit manual authorization of the final candidate revision and synthetic/emulator validation; no real-money operations. Preserve binary signature, manifest, permissions, architectures, exact revision and artifact verifier controls.
8. Do not publish or install an APK until the exact candidate passes compilation and emulator validation. Physical Samsung acceptance and recovery rehearsal remain separate.

The historical verified APK and main branch remain unchanged.

## Integrated candidate — 2026-12-07

- Branch: `integration/demo-lab-sdk54-audited-20261207`; reviewed revision: `369906a3bf2dc35e48f0f488f3089538cc909379`.
- Verified committed manifest blob identities match the table above. Android boundary source references the same two blob IDs. The candidate changes exactly eight paths against `bda9e9fac115ffe36b8a247e81097494129b43ce`, matching the manual workflow allowlist. No additional app source changes against that base.
- The candidate workflow retains exact revision and authorization gates, fresh zero-vulnerability audit, pinned native prebuild adapter, binary manifest/signature checks, emulator acceptance and final archive verification. Static inspection is not an execution result.
- The earlier manual run [47911179006](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47911179006) on `81ec5f8e52a27829a141572bbc963eb2ba89149f` stopped at dependency audit (18 reported findings; 1 high, 16 moderate, 1 low). It produced no candidate APK. Do not retry that superseded revision.
- No manual workflow run was found for the corrected candidate at this checkpoint. Remaining gate: owner-authorized dispatch of `DEMO candidate APK (manual only)` on the exact candidate branch, with `revision` equal to the reviewed revision and `authorization` equal to `BUILD_DEMO_ONLY`. No dispatch is authorized by this record. An APK is not available until the build and emulator gate pass; physical device acceptance is separate.
