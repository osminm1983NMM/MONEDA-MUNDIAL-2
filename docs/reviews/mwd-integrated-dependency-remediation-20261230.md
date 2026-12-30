# Protected build blocked by dependency audit — 2026-12-30

Run 52762026312 / job 163304928545, verified in GitHub Actions. The source gate passed 41 reachable files / 52 pins; the dependency install (scripts disabled) completed with 724 packages. The strict audit failed: 4 vulnerabilities (2 low, 1 moderate, 1 high). The job stopped before prebuild, Gradle, signing and APK inspection.

## Remediation proposal, not yet approved or executed
- The original pinned package overrides are tar 8.0.2 and minimatch 11.0.10 (four overrides). The live audit reported tar <=8.2.0 and minimatch 11.0.0–11.0.24; Expo and CLI are also implicated by dependency propagation. These are the observed ranges, not a guarantee that later versions are safe or available.
- Do not automatically force Expo 58.1.5 as suggested by npm; that is a breaking change from SDK 54.
- Verify published exact candidate versions via official npm registry; consider within-major tar >=8.2.1 and minimatch >=11.0.25, only if actually published and audit-clean. Keep direct dependencies and their locked versions unchanged.
- Draft: scripts/proposals/mwd-integrated-dependency-remediation-20261230.draft.sh. Bash syntax parsed; no command in the script was run. It requires explicit authorization and a hosted disposable runner, resolves a lock-only proposal, logs the exact lock differences and insists on zero audit findings; no lifecycle scripts and no build. Temporary files disappear; if retaining the proposed JSON for review is needed, arrange explicit limited retention in the future authorization workflow.
- A clean audit is necessary, not sufficient. Independently review all lock changes and update the SDK54/tar adapter's old exact tar pin (8.0.2) only after reviewing real API compatibility and hashes. Then pin the resulting package/lock and tooling in a new candidate, run separately authorized compatibility checks, and seek build approval. Do not reuse the previous source gate blindly or bypass it.
- 60/60 synthetic cases from the earlier exact application source remain historical evidence, not APK acceptance. All 51 Android cases remain pending. Do not touch main, Supabase, funds or physical devices.
