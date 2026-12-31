# Explicit HOME diagnostic blocked by framework/radio readiness — 2026-12-31

Official [run 52989128868](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/52989128868), job 164066967563, activation `9815d8c727a01c6c3e88d4fa038eab6c7916a149`. First attempt completed failure; 0 artifacts. Owner authorization and pinned inputs passed. An empty API35 emulator booted in verified private host namespaces after 467 seconds. No application package or APK involved.

## Observed sequence

- 15:28:40 UTC: all six checked framework services initially ready. Guest available memory 2,353,108 KiB. Sampled system log included two memory-pressure markers, no UI Automator-specific kill markers.
- Service polls 1–5 showed major services unavailable (activity, window, accessiblity, settings, package); boot animation returned to stopped on poll 3. Poll 6 showed several recovered services; polls 7–8 both showed all six ready. Emulator process log later contained broken-pipe and unavailable-activity-service warnings.
- 15:30:05 UTC: guest radio-restriction verification failed even after those two stable service snapshots. Services appeared ready again in the failure snapshot, memory available 2,477,724 KiB. Failed radio command not individually identified by this revision. No HOME launch or UI hierarchy dump was reached; it cannot determine if explicit HOME would solve the earlier rc137 failure.
- 45 host memory observations; observed minimum available 10,435,220 KiB (~9.95 GiB). Visible cgroup OOM/oom_kill counters and host vmstat delta were zero. Root cgroup counters unavailable. This does not establish a cause or exclude a guest-side issue.
- Final marker `MWD_GUEST_READINESS_NO_APK {"absence_verified":true,"app_suite_invoked":false,"build_invoked":false,"install_invoked":false}`. No candidate, build, installation, test of app, Supabase, balances or main branch changes.

## Next non-executed proposal

`scripts/proposals/mwd-empty-framework-radio-diagnostic-20261231.draft.py` blob `31484bca1da349ef8f238b214c6b53c12ebc312b` retains exact pinned host guard, requires a sustained framework observation (4+ consecutive samples, >=45 seconds, same observed system_server PID and boot status), and logs bounded exit/readback/error classifications for each individual radio restriction command. Rechecks host isolation and framework identity at each step, with fail-closed behavior. No HOME or XML hierarchy acquisition in this probe, no app suite. Does not expose raw guest data or process IDs. Python syntax parsed only, not executed; a separately pinned launcher and owner approval are required. If radio stability cannot be established, consider an approved hardware-accelerated isolated environment rather than repeated software-only emulation.

The frozen 25 cases remain unexecuted (0/25); the 53-case newer candidate is not runtime verified. No claim of Android fix or production readiness.
