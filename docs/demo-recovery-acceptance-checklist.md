# DEMO recovery acceptance checklist

Status: prepared, not executed. Scope: fictional balances and DEMO only.

## Before any recovery

- Obtain owner authorization for recovery rehearsal; identify source and a distinct isolated destination independently.
- Confirm destination is disposable, is not the source, cannot trigger real transfers, and has no production credentials or provider webhooks.
- Keep encrypted backup, independently recorded checksum, and private evidence outside Git, chat, and public CI artifacts. Never disclose passphrases.
- If a passphrase is suspected exposed, treat affected copies as potentially compromised. Create a newly encrypted backup using a fresh unique passphrase; changing a passphrase does not protect old copies.
- Identify backup format, database version, snapshot timestamp, schemas, roles, and external dependencies. Record exclusions. Do not assume a database dump includes files, secrets, provider configuration or session state.
- Do not restore over the source. Do not delete the last recoverable copy.

## Acceptance gates

| Gate | Required evidence |
| --- | --- |
| Archive | Independently trusted checksum, successful authenticated decryption and compatible backup format |
| Isolation | Independent destination identity and no real-money or external side effects |
| Restore | Completed isolated restoration with no ignored errors |
| Schema | Expected relations, constraints, indexes, functions, triggers and RLS definitions |
| Permissions | Private source and restored captures; all 31 supplemental controls match, with distinct cluster identities and the same recovery point |
| Authorization | Separate positive and negative account isolation checks; no unauthorized reads/writes |
| Accounting | Reconcile fictional opening balances, ledger movements, balances, reservations and pending transfers at a common snapshot |
| Replay | Confirm duplicate request prevention and safe recovery of ambiguous operations |
| Application | DEMO login, refresh, transfer, history, logout and account isolation after recovery |
| Evidence | Private dated records, exact source revision, snapshot identity and reviewer sign-off |

A catalog comparison alone never approves recovery. Capture identities and
snapshot provenance must be verified independently; two different files can
still contain copies of the same capture. A mismatch or missing evidence
blocks acceptance. Never publish capture fingerprints, raw records, keys or
database connection details.

## Canonical private comparator

Use the existing, stronger capture and comparison tools:
`scripts/capture-demo-restore-permissions.py` and
`scripts/compare-demo-restore-permissions.py`.
They require private local directories, file integrity manifests, independently
identified clusters and 31 controls (20 effective privilege groups, three role
metadata groups and eight baseline controls). Do not use a raw CSV-only
comparison as a substitute. No real captures in Codespaces or GitHub Actions.

When authorized, run the existing synthetic regression suite:

```sh
python3 tests/financial/demo-restore-permissions-manifest.py
```

Only on an authorized private workstation with independently verified service
configuration and an isolated restoration, use the canonical capture tool and
compare its two private output directories. Follow the tool's documented
arguments. Matching results remain supplemental, not proof of full recovery.

No command in this document authorizes execution, production changes, release
of real money, deletion of backups or promotion of an APK.

## Managed Auth/Storage table data — additional review candidate, 2026-12-08

The existing 31-control comparator remains mandatory. A separate [managed-data comparison candidate](../scripts/compare-demo-managed-recovery-review.py) adds row counts and aggregate digests for auth/storage tables, independently identified PostgreSQL 17 clusters and exact reviewed SQL identity. It does not return individual rows. Keep the private output outside Git and cloud tools. The scan rejects tables above 10,000 rows, unsupported foreign tables and incomplete results. It does not recover external Storage files, Vault, service configuration, sequences or demonstrate functional Auth.

Prepared [synthetic regression suite](../tests/financial/demo-managed-recovery-review.py), not executed. With explicit authorization, validate this candidate first on disposable fixtures. Before any real use, independently review its SQL and capture provenance, confirm common recovery point and keep an independently protected source capture. Never replace a prior capture. Only after isolated validation and approval, on the private workstation:

```sh
python3 scripts/compare-demo-managed-recovery-review.py capture source "$RECOVERY_POINT" "$PRIVATE_DIR/managed-source.json"
# After authorized isolated restore, before functional tests change data:
python3 scripts/compare-demo-managed-recovery-review.py capture isolated_restore "$RECOVERY_POINT" "$PRIVATE_DIR/managed-restored.json"
python3 scripts/compare-demo-managed-recovery-review.py compare "$PRIVATE_DIR/managed-source.json" "$PRIVATE_DIR/managed-restored.json"
```

A comparison match is supplemental evidence only. A mismatch or missing capture blocks the managed-data gate; do not weaken it to obtain a pass. Previous partial restoration of 42 application tables remains historical evidence, not a full recovery. Current work has not accessed the private computer, run tests or executed SQL.
