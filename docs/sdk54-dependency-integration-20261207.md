# SDK 54 dependency repair — reviewed integration checkpoint
Date: 2026-12-07. DEMO only. This document does not authorize APK compilation, release or production changes.

## Verified evidence
- Candidate source: 81ec5f8e52a27829a141572bbc963eb2ba89149f.
- Resolution: run 47912022451, artifact 16101746857, SHA-256 a5a9db808f80982013612a8ca26dfa5d67f8ce115631a37d42665dca0267eb97.
- Compatibility: run 47914907212, revision f7761dcc9ba4b8d0d6838a6e8c30ac35345fae18, artifact 16102772379, SHA-256 657959f994beb72b7799a32b7ad1b5a376d9ecff7af64d27520bebe6e602f113. Archive independently downloaded and digest matched; installation with scripts disabled, fresh audit, Expo alignment and Android JavaScript export passed.
- Both artifacts expire 2026-12-14. Preserve exact reviewed dependency files in version control before relying on long-term builds.
- Native prebuild run 47915185557 generated the Android project and correct package, but package.json byte check failed after Expo rewrote it. Correction 57a12d0efc69a10b2980598e546b31e4e3e54155 allows only exact platform-script normalization, restores the original bytes and rejects all other changes. Run 47915406087 is pending final result at this checkpoint.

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
