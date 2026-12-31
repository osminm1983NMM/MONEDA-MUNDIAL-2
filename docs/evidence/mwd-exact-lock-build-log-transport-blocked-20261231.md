# Protected exact-lock build attempt — log transport blocked, 2026-12-31

Run [53019657728](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/53019657728), job 164169434028, first attempt completed: **failure**. Approval commit `fdf2dd82340a6a88b0802f662d58d6481b6c9b0e`, staged commit `470cce1c971d351dcae87d7124cb998d98112aa6`.

The checkout step succeeded. At the official evidence preflight, GitHub CLI returned:
```text
the response contains terminal escape sequences; pass --allow-escape-sequences to output it anyway
Process completed with exit code 1.
```
The log contains the planned authenticated compatibility-log retrieval command and the error above; no final compatibility preflight marker was emitted. Node and Java setup and the protected compile/sign/inspect step were skipped. Zero workflow artifacts. No native build, APK, installation, or new financial test occurred. This does not invalidate the already successful official 43/43 compatibility run, which was independently verified previously.

The recovery proposal redirects the authenticated raw evidence log into a private, temporary file with GitHub CLI's explicit escape-sequence option. It does not print that file, execute its contents, or relax evidence parsing: the pinned parser still requires the exact 14+29 timestamped records, exact completion markers, official run/commit/job identities, and zero artifacts. Its output is constrained JSON; the build still requires a fresh strict dependency audit, the exact audited package/lock overlay, all 59 prior source input pins, temporary signature and static inspection. No bypass of failed proofs, no rerun of the old marker, no changes to source or lock. A new activation requires explicit owner approval.

No Supabase, balances, real money, or main-branch changes.
