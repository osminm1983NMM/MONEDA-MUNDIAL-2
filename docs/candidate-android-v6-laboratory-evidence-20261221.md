# Android V6 laboratory evidence — 2026-12-21

Status: **OFFLINE LAB SMOKE PASSED — PHYSICAL DELIVERY NOT APPROVED**

- Workflow run: 50926967024; attempt 1; job 157209405441, completed successfully.
- Source: 99544f75f5f33186ddeb20d37ca0f7575b8a8789.
- Helper: 803de7420eec89adcc06b51cdaa367a92d801524.
- Workflow revision: 5a61e0ab2faf6f6712c782b0462a326c07501ee1.
- Artifact 17493520622, 27,822,570 bytes; downloaded and independently hashed.
- ZIP SHA-256: 00ddb1b1412b0373026c193ad4bb0b137c5732d7bfe1bf1217901913a7d35ddf.
- APK SHA-256: ed962cdc14e60f58dfbab63256cd42a6394243580737a73921cd6421f9708358.
- Expected certificate SHA-256 from CI: 7bf907f770e7bdf9ece839f7055f19bea69e5a98dd50bcd8465561d382399378.
- Dependency lock SHA-256: eef257af5444aab7f21eb94a51d861d0108021ae7a2facc6dcd12fa6b015c6b3.

Independent archive review: ZIP hash matched GitHub metadata and job logs, all 15 entries passed CRC, APK and lock hashes matched their manifests, provenance matched pinned revisions. The APK hash matched both binary and emulator checks. Expo 58.1.4 and plist 5.0.1; fresh production dependency audit reported zero findings. The archive includes an APK .idsig sidecar (not independently verified, not needed for ordinary APK installation). No independent local apksigner execution was performed; signature verification was performed by CI and corroborated by the matching APK hash.

CI verified a fresh emulator, no existing candidate, three consecutive offline checks before installation and after launch, successful install, explicit MainActivity cold launch with Status: ok, expected blocked-connection screen and running process. The APK is only a disconnected laboratory candidate; no physical acceptance, backend integration, live financial operations, or release approval. Earlier 60 financial unit/integration checks and 12 synthetic accounting controls are historical and not rerun here. Disposable signing key is not a production signing key.

Run: https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/50926967024

No change to Supabase, balances, installed application, or main in this review. Physical intervention requires separate approval and device-side verification.
