# Lock-only audit initial attempt stopped at npm configuration — 2026-12-31

Official [run 52989813341](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/52989813341), job 164069278851, activation `5bb3304c25f9672ff3b9ca1bbefd690a1bcaaa3e`, first attempt failed; zero artifacts. Separate approval, pinned input and prior metadata check succeeded. The proposed package was generated in a temporary folder. npm exited before resolving configuration:

```text
Exit prior to config file resolving
cause
double-loading config "/dev/null" as "global", previously loaded as "user"
```

No actual lock reconstruction or fresh audit result, node_modules installation, application, APK, or production operation occurred. This is a launcher configuration error, not evidence of a vulnerability or package incompatibility.

Correction: create two distinct, empty, private npm config files in the disposable home rather than assigning the same /dev/null pathname. All existing candidate/package/metadata hashes, scoped lock checks, engine-strict, ignore-scripts and strict audit remain unchanged. This correction does not expand the owner's authorized lock-only operation. Preserve the failed workflow and activate one separate recovery workflow; no app tests, APK, Supabase, balances, or main changes.
