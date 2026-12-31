# Scoped lock reconstruction reached scope gate — 2026-12-31

Official [run 52990097786](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/52990097786), job 164070228476, first attempt failed, zero artifacts. Activation `8a6c2e465fe892aeb7ec83e7f9d52625876dc86a`. Exact owner approval, metadata evidence, and input pins verification succeeded. The prior npm config conflict was corrected; npm lock-only reconstruction emitted `up to date in 1s`. The next control rejected the result:

```text
MWD_SCOPED_LOCK_BLOCKED: out-of-scope lock delta: node_modules/@expo/fingerprint/node_modules/minimatch
```

No audit result, candidate approval, installed node_modules, APK, or production operation. The original pinned lock's affected path is minimatch 11.0.31 (the same integrity is also present at node_modules/expo/node_modules/minimatch and node_modules/glob/node_modules/minimatch). The @expo/fingerprint parent declares minimatch ^10.2.2 but the previous audited overlay pins 11.0.31. Exact meaning of the candidate delta is unavailable because the safety gate terminated before producing a candidate ledger and temporary files were removed. Do not assume relocation, metadata-only change or security regression.

Proposed separate diagnostic: reconstruct the identical package lock in temporary storage and emit bounded, sanitized registry record differences and actual old/new minimatch resolution paths for fingerprint, CLI and glob. No audit, scope approval, package change, application, installation or APK. The existing scope gate stays unchanged. Separate explicit approval required.
