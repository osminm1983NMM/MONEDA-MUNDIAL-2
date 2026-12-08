# Financial fresh-session integration review — 2026-12-08

Status: review drafts only. No migration, execution, production release or test dispatch authorized. All seven proposals are separate from the frozen Android binary and hosted database.

| Dependency order | Review revision | Scope |
|---|---|---|
| 1 | 4ccda12cdb7fff6ab7b73661ead32845f24cd6e0 | Private fresh-session helper v2 |
| 2 | 837a9e79ff732aaa43551ec7263f7f6a1e2a3525 | Transfer |
| 2 | d0c195f28d2e22a857bc93ebb0b30aa3fec1f3ae | Contribution |
| 2 | 0ceb769c4e93fe701ba4da8fb1502fbf3c46a9b7 | Synthetic conversion quote |
| 2 | f906cec5452b39f32fe107537f9aeb01197033c9 | Conversion confirmation |
| 3 | f8239aa4b243a02460bd819af2a99c24b19024c2 | Merchant payment; depends on receipt linkage schema and transfer |
| 4 | d7d71e4fbb877de32b81019289057f858f426f0b | Versioned receipt read wrapper; depends on participant-filtered v1 history and private fresh-session helper |

## Integration constraints

- Compare current exact function definitions, owners, ACLs, volatility, search path, triggers, constraints and dependencies before constructing any isolated integration. These drafts derive from earlier reviewed sources; they are not proof of compatibility with current hosted code.
- Preserve previously reviewed expiry checks, pause triggers, balance reservations, account ownership and idempotency. Do not remove existing restrictions or overwrite later fixes. Preserve three historical paid requests as unverified unless authoritative linkage is established.
- Retain v1 helper and the existing STABLE history endpoint for existing callers. The separate proposed VOLATILE v2 receipt wrapper uses fresh authorization before and after retrieval, checks participant identity, rejects malformed classification, and emits only seven approved fields. It changes the v2 RPC from invoker to definer; review owner, least-privilege grants, PostgREST POST routing and existing client compatibility explicitly. Do not grant direct access to private helpers or tables. The legacy receipt schema must already be present in the isolated fixture. This wrapper does not resolve historical payment attribution or prove atomic revocation.
- Preserve per-module review-only exception and rollback safeguards. Do not concatenate the drafts, strip blockers on the hosted system or treat dependency order as an executable migration.
- The fresh-session checks cannot guarantee atomic revocation after the last check; this residual race requires explicit acceptance or further design.

## Deferred acceptance sequence

1. After explicit authorization for synthetic testing, create a disposable PG17 fixture and compare exact baselines.
2. Rehearse fresh-helper and individual module changes; verify denial after observed lock waits, duplicate replay, and no writes on rejection.
3. Validate combined payment/transfer rollback, conversion quote/confirmation consistency, journal and reservation invariants, privileges and legacy client contracts. For the versioned receipt reader, also verify empty history, unrelated participant rejection, missing/malformed classification rejection, revoked session denial, no extra fields, unchanged v1 response and the 50-row limit.
4. Require separate private full recovery evidence, approved migration and rollback plan, and owner authorization before hosted changes.
5. Require differential physical Android acceptance before feature enablement. Keep real payments disabled.

No tests executed, no hosted change, no merge. The existing manual receipt rehearsal does not validate these new v2 drafts. APK unchanged.
