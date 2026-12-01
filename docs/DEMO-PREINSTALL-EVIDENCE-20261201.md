# DEMO — read-only preinstallation evidence, 2026-12-01

Scope: DEMO only. No production, funds, schema changes, account changes or deployment.

The exact repository script `scripts/proposals/demo-session-install-preflight.sql` from `build/lab-final-privacy-candidate-20261130` was executed inside BEGIN READ ONLY / COMMIT against the existing DEMO database. All 14 expected function signatures returned matches=true (13 public functions and one private session guard). This confirms the checked definitions, volatility, security-definer flag, owner, search_path and effective execute permissions for the tested roles at query time. It is not a full semantic security audit and does not establish backup restorability.

The repository contains an isolated-only captured function rollback and an isolated-only combined table-policy restore script. Their fixture guards deliberately prohibit execution on the hosted database. These are not a complete database backup or authorization to install.

Release gate: retain existing acceptance evidence; do not deploy hosted security changes until a recoverable database backup and an isolated restoration with integrity checks have been independently evidenced. No new paid resource created. The latest APK's independent verification and physical acceptance remain separate requirements; no claim of final completion. This evidence-only branch does not alter the Android candidate or main.
