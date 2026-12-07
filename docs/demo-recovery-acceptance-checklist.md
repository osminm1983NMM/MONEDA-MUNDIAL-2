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
| Permissions | Private source and restored catalog captures; all 20 effective privilege groups match |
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

## Offline comparator

Run the prepared synthetic regression suite when explicitly authorized:

```sh
python3 scripts/audit/test-compare-demo-restore-privileges.py
```

After authorized collection of independent private captures:

```sh
python3 scripts/audit/compare-demo-restore-privileges.py /private/source.csv /private/restored.csv
```

Exit 0 means the 20 catalog groups match only; 1 means mismatch; 2 means invalid
input. Keep all other acceptance gates independent. Record outcomes privately.

No command in this document authorizes execution, production changes, release
of real money, deletion of backups or promotion of an APK.
