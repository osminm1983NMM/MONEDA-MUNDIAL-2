# Integrated DEMO — post-build dependency review

2026-12-24. Static source inspection only; no dependency update, npm install, audit rerun, build or emulator execution.

Frozen source c73178c46383064a19448a3cea8822274f9726dd; package.json blob 7bc12777e85d0c6bc94c6d223715faf7d092c865; package-lock.json blob 4f5077ce746b0f042e7ce88b85d9212f0b81bb9b. The lockfile was parsed and all installed glob paths inventoried from its packages map.

| Lockfile location | Resolved version | Parent requested range |
|---|---|---|
| node_modules/@react-native/codegen/node_modules/glob | 7.2.3 | ^7.1.1 (codegen 0.81.5) |
| node_modules/react-native/node_modules/glob | 7.2.3 | ^7.1.1 (React Native 0.81.5) |
| node_modules/rimraf/node_modules/glob | 7.2.3 | ^7.1.3 (rimraf 3.0.2) |
| node_modules/test-exclude/node_modules/glob | 7.2.3 | ^7.1.4 (test-exclude 6.0.0) |
| node_modules/glob | 14.0.6 | Expo-related overrides |

All five lockfile entries lack a dev-only flag. This classification is not proof that these packages are bundled into the APK or reachable at runtime. Existing overrides pin Expo config, config-plugins, fingerprint, CLI and metro-config to glob 14.0.6. Do not apply a blanket major-version glob override to consumers of the legacy API. The successful build 51599267188 reported zero vulnerabilities in the production lockfile audit at that time, along with four deprecation warnings; neither proves comprehensive security.

Preserve the validated build source. In a separate dependency branch, identify the supported Expo/React Native compatibility matrix, review parent upgrades and API differences, and regenerate the lockfile only after approval. Check native codegen, Metro bundling and APK permissions/signatures; rerun the applicable synthetic suites and compare results before promotion. No upgrade is asserted to be safe yet.

## Immediate runtime gate

Read-only host metadata workflow .github/workflows/mwd-integrated-host-preflight-20261224.yml blob 5403533cb083dac416838db9ead4211c9cf2a488 verified from the draft branch. It pins source 058c2a0104cbfdf4c42c5b579674a156fdf05aac and diagnostic blob 06a3de14eebbe1e78e7cd8a9eb8c366bbbca09dc. Trigger requires separate approval file docs/authorizations/mwd-integrated-host-preflight-20261224.txt with two lines MWD_INTEGRATED_HOST_PREFLIGHT_AUTHORIZED and the pinned source commit. No permission changes, KVM open, device operations or dependency installs. Its result describes only the selected runner, not readiness of a future runner. Do not bypass host restrictions. The APK from the successful build was not retained. Runtime evidence requires a separate authorized build-and-emulator session after host feasibility is established.
