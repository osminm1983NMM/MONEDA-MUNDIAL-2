# Android DEMO export — verified evidence, 2026-12-23
Run: https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/51448997058
Job 158985392008, completed success. Trigger 3e649823b2733a800331adb7781ad1ef3660acc2. Reviewed source 0d06d0f0aa6f09a3d16e31b4071c1125e64e35bd.
Prior evidence: 121/121 synthetic cases in run 51446312195.

Actual logs: Node 22.24.0, npm 10.9.9; 724 packages installed with lifecycle scripts disabled during acquisition. npm audit --package-lock-only --omit=dev --audit-level=low reported zero vulnerabilities. Deprecation warnings remain for rimraf 3, inflight 1, glob 7 and Node 20 action runtime. Audit is not a security guarantee. Dependency acquisition and audit required registry access; rebuild and Metro export ran unprivileged in verified separate network namespace.
Metro: 591 modules, 8062 ms, one Android Hermes bundle (1.77 MB), metadata.json (153 B).
SHA-256:
- e00e1e1a5475896f39e14fe4c7c9ac4fce7b360cbcdf37b279ccb7061dca28bc  AppEntry-d031614509096ef8f8b055ec4a32ee59.hbc
- 7519754a80f922bee977013e8c43d831ad34de4cafbb7d0d93cfee654224bfa4  metadata.json
- 8e0a63d582d673daf85ef3d0411af5c538c9031ef0178edd26c102d4f6362d08  package-lock.json

Bundle was generated in a disposable directory and removed at job exit; no downloadable APK or bundle artifact was retained. This is export acceptance only, not native build, manifest from real APK, signature or emulator acceptance. No modifications to Supabase, balances, main or installed app.

Next independent authorization: protected native build of com.monedamundial.app.offlinedemo from the pinned source, using disposable checkout, no production credentials, internal signing only, verify actual manifest, certificate and ABI, record APK hash. Prior KVM blocker remains for runtime acceptance; do not attempt bypass. No publishing, no installation on owner's phone, no production financial service.