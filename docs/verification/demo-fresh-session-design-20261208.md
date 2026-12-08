# Fresh-session design review — 2026-12-08

Status: proposal only, no execution or deployment. Existing v1 guard remains untouched. PostgreSQL 17 [volatility documentation](https://www.postgresql.org/docs/17/xfunc-volatility.html) explains why STABLE functions retain the calling statement snapshot and VOLATILE functions acquire snapshots for their internal queries. The separate v2 candidate uses READ COMMITTED, a current wall-clock sample, the existing JWT identity checks and a fresh lookup; rejects unsupported isolation and remains inaccessible to API roles.

## Integration boundaries for later review
- Receipt payment: check after payment row lock, before historical replay; transfer must independently check after both wallet locks before replay or mutation. If a final payment-link check fails, raise an error and roll back the entire outer transaction, including nested transfer.
- Contributions: check after wallet lock. Conversion: check after quote lock for replay, and again after ordered pool and wallet locks; independently recheck quote expiry. Do not reintroduce an old vulnerable conversion definition.
- History: do not call a fresh helper inside an existing STABLE public wrapper without reviewing volatility, PostgREST behavior and compatibility. Preserve old response contracts. Never replace v1 globally by inference.
- Remaining race: revocation committed after the last check may not prevent an already authorized transaction from completing. Do not promise atomic revocation; serialization with Auth would require a separate provider-compatible design and lock/deadlock review. No locks or changes to managed Auth tables proposed.

## Deferred synthetic acceptance matrix
Use two or more independently controlled sessions in disposable PostgreSQL 17; synchronize on observable lock waits rather than sleep alone. Record exact candidate SHA, isolation level and before/after counts, no personal data.
1. Live session proceeds once; existing valid replay remains idempotent.
2. Revoke session in a separate transaction while payment or wallet lock is held; commit revocation before releasing lock; expect rejection and no balance/operation/link changes.
3. Session expiry during a confirmed lock wait; expect rejection after release.
4. Wrong user, deleted/banned/anonymous user, missing or malformed session ID; expect denial.
5. Repeatable read and serializable isolation: candidate denies; ensure application contract does not silently bypass check.
6. Auth row changes after final check: document allowed in-flight completion limitation, not a PASS for atomic revocation.
7. Confirm no direct helper EXECUTE for API roles, unchanged v1 definition, no fixture residue and full rollback.

Do not run these cases until owner authorizes tests; do not promote or enable receipt history before verified recovery, review and physical acceptance. No APK changes or hosted execution in this block.
