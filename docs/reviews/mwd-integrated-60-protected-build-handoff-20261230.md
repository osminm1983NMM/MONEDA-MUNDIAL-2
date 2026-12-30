# Integrated 60 → protected DEMO APK handoff (2026-12-30)

## Confirmed source and prior evidence
- Frozen source: e9972eab8f4fc62a0962b2a2b2731aff044ac976.
- Read-only comparison of the current and frozen Git trees: all 52 manifest entries match their fixed blob IDs, including 41 reachable source paths, 4 config, 3 build/inspection tools and 4 UI checking drafts. All 28 synthetic source pins are the same as the corresponding build manifest pins.
- Source gate, protected build helper and manifest blobs also match the plan. No application sources changed during this handoff.
- GitHub Actions run 52759880975, attempt 1, job 163297645466: completed successfully on 5ad4981c6c3a7fff0cca72c3782e049986427eb3. The previous log review recorded 60/60 synthetic cases. Evidence: docs/evidence/mwd-integrated-60-20261230.json (blob 319b04caefb96a20dc411b8056864fa9a967b9f7).
- This is source continuity, not an assertion that all source modules were exercised at runtime.

## New inactive build workflow
scripts/proposals/mwd-integrated-60-protected-build-workflow.draft.yml
- YAML parse and static shell syntax review succeeded; neither shell block was executed.
- Requires a separately authorized exact approval marker, explicit branch, prior evidence file and live GitHub Actions success, and checks the original candidate's immutable controls.
- Checks out only the frozen source in a clean temporary detached clone without a Git remote. Runs the existing pinned protected build helper; temporary dependencies, signing identity, APK and static inspection only. Logs SHA-256 and signature evidence. No APK is uploaded or retained for later installation.
- The workflow is not registered under .github/workflows, the authorization marker does not exist, and the build has not run. Network downloads may be necessary for dependency installation, but no Supabase or production credentials are supplied.
- Separate runtime authorization remains necessary: the existing runtime draft is tied to an earlier branch and is NOT activated, nor is its previous approval portable to this candidate.

## Exact status
60 synthetic tests passed previously; 0 new functional tests or builds executed during this handoff. 51 Android UI cases planned (25 regression, 7 remittance review, 10 interactive Pay/Nexus/Intelligence, 9 asset scenarios), 0 validated on this candidate. Do not infer Android acceptance, APK availability or production readiness.
