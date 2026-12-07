# DEMO conversion release gate — 2026-12-07

Status: isolated rehearsal approved; hosted deployment BLOCKED; new APK not built.

## Verified evidence
- Android integrated source revision d936f7aae1d1208250ba3d684489a17ae2376eed: [71 passed, zero failed](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47946057975). Synthetic tests, no physical device or hosted transactions.
- Isolated PostgreSQL 17 security/expiry [both jobs passed](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47946243734): live session checks, account ownership, expired quote rejection after lock waits, accounting preservation, replay and reversal. Synthetic auth and data only.
- Combined five-function rehearsal revision b6ec1152263cd03d63de8930adf3b0524de75b01: [passed](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47947494685), job 147076651588. Exact function definitions and metadata verified after apply, rollback and reapply. The preceding run failed in the fixture comparison of catalog functions; corrected to use the saved target OIDs. This does not certify concurrent deployment or a live Supabase Auth integration.
- Read-only hosted release state: BASELINE_ONLY, five targets and two unchanged dependencies matched on 2026-12-07. Recheck immediately before any authorized installation.

## Blocking gates (not satisfied)
1. Private encrypted backup: the prior backup and external copy are documented; 42 application tables were partially restored. Full compatible isolated restore, scope, latest recovery point and managed Auth/Storage/role coverage remain unverified. No private archives or credentials in Git/CI/chat. Do not use the separate financial LAB as a restore target.
2. Explicit separate authorization for hosted installation and rollback after recovery acceptance. Fixture-only scripts must not be executed against the hosted source. Prepare and independently review a hosted deployment procedure, including locking, baseline and candidate fingerprints, and recovery.
3. Controlled live DEMO authentication/functional verification and exact post-deployment state. Do not enable real money.
4. New Android APK build with exact reviewed source and updated CI boundary; physical Samsung acceptance remains separate.

Preserve prior APK revision 369906a3bf2dc35e48f0f488f3089538cc909379 and [verified artifact](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47936728324/artifacts/16113342393). No hosted data or code changes were made by this review. Do not report the release ready based solely on rehearsal success.
