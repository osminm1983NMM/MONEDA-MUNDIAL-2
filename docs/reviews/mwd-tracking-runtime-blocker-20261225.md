# Android runtime attempt — KVM blocked; alternate pathway prepared

- Owner-approved attempt: commit a25924233026ec5d3b96e130ba7670815f3fa3e8.
- Execution: [run 51875476829](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/51875476829), job 160382306810, completed/failure.
- Frozen-source/authorization and prior evidence gate: success.
- Infrastructure preflight: failure; exact log: BLOCKED: KVM inaccessible. No permission changes attempted. Exit 3.
- Node/Java setup, fresh APK compilation, emulator install and runtime suite: skipped. 0 of 13 new UI checks executed; neither app runtime success nor failure established.
- Prior protected build run 51874156007 remains successful; its temporary APK was destroyed, not reused or distributed.

## Separately authorized software-only alternative (prepared, not executed)
- Proposal script blob 08b7b69cf1ca2d2a86a27f2927356bd70c505b33; revision 4c6dc27bdd022ee665220bb831b748bd5814bf11.
- Guarded workflow blob 0233eb23b68eaa416c4a415f757311566862ab0a; marker intentionally absent.
- Use official SDK AOSP image and bounded software emulation without KVM or privileged host changes. Boot first; only if boot completes, rebuild/sign/static-inspect the frozen candidate, and run the existing 13-check synthetic UI harness on that single disposable offline AVD. The previous software option and library proposal are design references, not proof of successful software boot.
- If SDK setup, dependencies, boot or runtime times out/fails, report the actual blocker. No assertion of runtime readiness, no APK/artifact publication or personal device installation.
- No changes to Supabase, balances, main, installed application, KVM permissions or real funds. Separate owner authorization before starting this alternative.
