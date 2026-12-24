# SDK license review decision — 2026-12-24

Prior read-only comparison: run 51617618936, all three package matches false. Keep the acquisition gate closed.

## Official reference review
- Android repository License.java: https://android.googlesource.com/platform/tools/base/+/mirror-goog-studio-master-dev/repository/src/main/java/com/android/repository/api/License.java
- Official SDK Manager documentation: https://developer.android.com/tools/sdkmanager
- Android SDK terms: https://developer.android.com/studio/terms

The repository implementation hashes the license value encoded in UTF-8 with SHA-1 and compares exact lines in the record associated with the license ID. The previous Python implementation follows that core mechanism. No evidence justifies trimming, substituting old hashes or manufacturing records. Differences in metadata selection remain possible; do not infer legal invalidity from the failed comparison.

## Owner-controlled path
1. Review applicable license terms from the official SDK tooling, including any additional terms for the selected packages. Only the authorized person may decide whether to accept.
2. Prefer a disposable environment whose legitimate license records already cover the exact components. Otherwise use official interactive SDK tooling to present the actual terms to the authorized person. Never generate license records manually, pre-answer all prompts, or reuse the existing approval for a new license acceptance.
3. If a valid environment becomes available and the owner separately authorizes acquisition, use the hardened temporary SDK procedure (workflow at 27fabbbf53737e72c88c14dae9330f9ece8bff99). Confirm license scope on that environment; the prior inventory on a different runner is not sufficient.
4. Boot without KVM acceleration only if supported by host policy. No host permission changes. A boot success does not establish application acceptance.
5. Separately authorize fresh build and disposable emulator runtime acceptance of the combined quote candidate.

Alternative: owner-managed Android Studio emulator on a suitable computer, with licenses reviewed by the owner and normal administrator-approved virtualization support. Do not install the DEMO on an existing physical device without separate permission.

## Parallel runtime readiness
Preserve the candidate at 3dba852b7baa502a59d37c95b643fb01465a690d and the build record 58dc6b60c3a90b27c3a5785ea27ac1d36f8157e0. Review script 3acaed36d8fbf0790f3a645179694aea78123c35 remains unexecuted. Prioritize six scenarios: initial, decimal, invalid, recovery, maximum, restart. Confirm financial history and digital balances stay unchanged across hypothetical inputs. Require capture provenance, screenshot inspection, actual UI interaction and crash/ANR review. No real-money features.

No tests, installations or license acceptances performed in this review. No Supabase, balance, permission, main or installed app changes.
