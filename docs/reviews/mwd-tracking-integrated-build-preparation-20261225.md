# Protected integrated Android candidate — build preparation only

Source e3c3a079f47ece2f754dec9cc5dff4ddaa474c00 (based on f3e17221a8398a784d5b2c1bc9d02525df2cf2ad).
- Accessible screens plus synthetic independent reconciliation and before/after-confirmation cancellation.
- Accounting module: run 51877844396, 6/6 synthetic cases passed, checked as prerequisite.
- Previous frozen tracking candidate: 14/14 synthetic tests run 51873602230; internal APK inspection run 51874156007. Neither run proves runtime acceptance of this integrated candidate.
- Thirty-three build input snapshots (28 pinned app/source files including package manifest and dependency lock; five build support scripts). Package.json is initially pinned and its known Expo prebuild script-only transition separately verified.
- Integrated source gate blob 4dd68cd285a7a58fc6e1b4d26fae154e2178eaa4; build script blob 7b8746b15718fb57bbaabc16d013203fdb9e593c; guarded workflow blob 62c6592fa2a5a242cd9a335cb7577ec55aa30c28.
- Same dependency lock, Expo SDK54 tar adapter, build architecture and static manifest restrictions as the previously successful frozen build. The new source pins include the seven accounting paths and three updated UI sources.
- Separate build authorization marker is absent. No new compilation, source-gate execution, signing, tests, installation or publication has been performed as part of preparation. A later successful internal APK build is not Android runtime proof. No upload or retention by default.
- TCG run 51878123811 concerns the old frozen candidate and is independent of this draft. Do not cancel, overwrite or count it as validation of the newer UI. No production data, balances, Supabase, main, or installed-user-app changes.
