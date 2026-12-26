# Minimal offline tracking dependency profile — proposed, not approved for installation

Baseline: a3c637393949227737ae6df64c9d211610fd6183. Keep the active root package.json and package-lock.json unchanged until dependency resolution and a protected build are separately authorized.

## Read-only dependency graph evidence

The original lockfile v3 was fetched from GitHub and its Git blob hash verified locally (4f5077ce746b0f042e7ce88b85d9212f0b81bb9b). Node 24.24.0 / npm 11.21.3's bundled Arborist loadVirtual was used for structural analysis only. There was no package installation or test execution.

- Original graph: 734 non-root package entries.
- Proposed graph: 718 non-root package entries, all reachable from the four retained direct dependencies.
- Removed 5 unused direct dependencies and 16 total unreachable package entries.
- All 718 retained lock records are byte-equivalent as JSON objects; their versions, resolved URLs and integrity fields are unchanged.
- No required edge was missing in the retained virtual graph.
- The original and proposed graphs have the same nine INVALID edges related to glob/minimatch overrides when interpreted by this npm version. These are inherited discrepancies, not a clean npm resolution or a new compatibility claim.
- An offline package-lock-only resolution attempt was blocked by ENOTCACHED for glob. No lifecycle scripts were allowed; no network fetch or node_modules installation occurred.

## Proposed files

- `mwd-tracking-minimal-package.manual.json`: only the four direct dependencies needed by the active entry, pinned to their existing locked versions. Existing overrides retained.
- `mwd-tracking-minimal-package-lock.manual.json`: derived proposal, not generated or accepted by a complete npm resolution.

Direct versions:
```json
{
  "expo": "54.0.38",
  "react": "19.1.0",
  "react-native": "0.81.5",
  "react-native-safe-area-context": "5.6.2"
}
```

Unreachable entries omitted:
- `node_modules/@react-native-async-storage/async-storage` (2.2.0)
- `node_modules/@supabase/auth-js` (2.119.2)
- `node_modules/@supabase/functions-js` (2.119.2)
- `node_modules/@supabase/phoenix` (0.4.5)
- `node_modules/@supabase/postgrest-js` (2.119.2)
- `node_modules/@supabase/realtime-js` (2.119.2)
- `node_modules/@supabase/storage-js` (2.119.2)
- `node_modules/@supabase/supabase-js` (2.119.2)
- `node_modules/expo-secure-store` (15.0.8)
- `node_modules/fast-base64-decode` (1.0.0)
- `node_modules/iceberg-js` (0.8.1)
- `node_modules/is-plain-obj` (2.1.0)
- `node_modules/merge-options` (3.0.4)
- `node_modules/react-native-get-random-values` (1.11.0)
- `node_modules/react-native-url-polyfill` (2.0.0)
- `node_modules/tslib` (2.8.1)

## Release boundary

The EAS profile pins Node 22.14.0. A separately authorized disposable environment with the necessary cached registry metadata must resolve and validate the dependency profile using the approved toolchain. Compare retained versions and integrity against the baseline, investigate the nine inherited override discrepancies without weakening security overrides, and require clean dependency resolution before adopting any replacement lock. Then re-pin the source gate, run the approved synthetic tests, compile and inspect the merged Android manifest/permissions, signature and runtime. Do not copy the proposed lock into the active root, publish, install, or enable hosted operations on the strength of this graph analysis.

No changes to Supabase, balances, permissions on a device, main, existing APK, or the current root dependency files.
