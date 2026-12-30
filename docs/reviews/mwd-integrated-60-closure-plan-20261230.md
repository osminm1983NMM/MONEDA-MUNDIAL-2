# Moneda Mundial 2.0 — consolidated validation block (2026-12-30)

Status: prepared but inactive. No synthetic case, Node runner, workflow, build, APK install, device interaction or production operation was executed.

## Verified repository metadata
Frozen candidate source: e9972eab8f4fc62a0962b2a2b2731aff044ac976.

A read-only GitHub tree comparison during preparation confirmed that all 52 pinned files in the existing candidate source manifest match its Git blob references; no metadata mismatch was found. The four inactive regression proposals also match their source pins, comprising 28 distinct source modules and 60 distinct case names. This is source identity evidence, not a passed regression, application execution, syntax acceptance or Android result.

| Group | Cases |
| --- | ---: |
| DEMO remittance, Pay and Nexus data boundary | 16 |
| Digital assets, canonical numeric data and MW Intelligence | 18 |
| Remittance tracking/review identity and FX parity | 12 |
| Bound receipt history, replay, capacity and removal | 14 |
| **Total** | **60** |

## Cohesive inactive mechanism
- `scripts/proposals/mwd-integrated-60-case-plan.draft.json` pins the exact source revision, 28 distinct source modules, four harness blobs and every expected output label. It also pins the existing candidate manifest, source gate and build helper.
- `scripts/proposals/run-mwd-integrated-60-isolated.draft.py` checks the candidate's 52 pinned inputs, ancestry, clean disposable checkout without Git remotes, approved marker, Node version and externally created network isolation. It materializes only 28 source files and four approved scripts (32 files total) into a temporary fixture. Child Node processes receive an empty credential environment, read-only filesystem permission limited to that directory, no write/child-process permissions and a hard time limit.
- The runner compares the complete ordered stdout and exact success marker with each reviewed group, requiring zero exit status and empty stderr. It stops at the first incomplete group and reports a structured machine-readable ledger, verified case count, and stdout/stderr SHA-256 digests. A failed group earns no pass credit. The result is not an APK, production certification, provider verification or real-money approval.
- `scripts/proposals/mwd-integrated-60-isolated-workflow.draft.yml` is deliberately outside `.github/workflows`. It proposes a disposable hosted runner and transient network/mount namespaces with unprivileged execution after reviewing the exact approval. Neither the workflow nor approval marker is registered in this revision.

## Future activation boundary
Separate explicit owner authorization of this exact candidate and the 60 cases is mandatory. The marker at `docs/authorizations/mwd-integrated-60-20261230.txt` must not exist until that decision, and an activation workflow must be separately reviewed before registration. The draft requires the exact Node version v22.24.0, disposable Linux host, and available transient namespace setup; if these prerequisites fail, the block stops, rather than relaxing isolation. The namespace and permissions are a scoped layer for these reviewed fixtures, not a sandbox for arbitrary hostile code.

Android remains a separate future 51-case runtime plan. The APK has not been compiled or installed and the six pillars remain DEMO-only. No Supabase, actual balances, main branch, signed release or publication was changed. No production-readiness claim.
