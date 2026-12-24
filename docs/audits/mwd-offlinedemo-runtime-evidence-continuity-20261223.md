# Offline DEMO — runtime evidence continuity (2026-12-23)

## Verified historical CI evidence (read-only review)
- [Run 51467289491](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/51467289491), job 159047308700: success.
- Authorization commit: 7b7aedfce5982e0c3fd9555ff6769911274a77ec.
- Actual checked-out application source: 551b6b1cc38c72b07edf13506be8c429af87cab0.
- Gradle: BUILD SUCCESSFUL; 313 tasks executed.
- Package: com.monedamundial.app.offlinedemo; reported manifest permissions limited to VIBRATE and its own DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION.
- Internal signing: one signer, v2 and v3 verified; self-signed internal certificate, not a distribution identity.
- APK SHA-256: 9f1020bb551110fb4be5ead5737ecb58b2197267a1fc160c0f953292df135e08.
- Signer certificate SHA-256: 2bbaed6bee90bb8aedf318d168c52a3edee65ff93eba68304de856921ba4e455.
- APK size: 34507551 bytes.
- Artifacts endpoint returned zero entries. The job explicitly reports the APK was not installed, published or retained.
- Gradle and Node action deprecation warnings remain maintenance items; they did not prevent this run from succeeding.

## Blocking finding
The manual smoke gate needs the exact APK bytes and its signer hash. The previous runner did not retain the binary and generated a temporary signing key. A rebuild cannot be assumed to have the same hash or signer. Historical hashes are evidence only, not inputs to certify a different build. The old binary cannot be recovered through the observed Actions artifact listing.

## Proposed next authorized execution (not run)
1. Pin the reviewed source revision and a separately reviewed harness revision; keep both identities in the evidence.
2. In a trusted disposable job, provision the isolated emulator and build/sign a fresh DEMO candidate using temporary internal credentials. No production secrets, no Supabase, no physical device.
3. Before installing, verify the fresh binary digest, signer, manifest, and ABI; keep the exact file in the same controlled session. Do not substitute the historical digests above.
4. With external network isolation independently verified, run scripts/proposals/smoke-mwd-offlinedemo-support.manual.py against that same file; verify installed bytes, launch, force-stop and relaunch. Reject if any invariant fails.
5. Separately verify foreground, crash/ANR observations and the 22 expected synthetic UI labels in both phases with independently attributable evidence. Initial launch alone is insufficient. Do not claim functional acceptance merely from a process ID or a static label scan.
6. Preserve non-sensitive evidence (source, harness, run ID, fresh APK and signer hashes, ABI/API, outcomes), discard the disposable environment and temporary key. No APK publication or installation on a user's device. Further distribution requires separate approval.

## Boundaries
This is a documentation-only audit on an isolated branch. It does not run tests, change the app, alter balances, modify Supabase, merge main or authorize execution. Runtime acceptance remains pending.
