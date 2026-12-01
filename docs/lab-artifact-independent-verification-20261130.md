# Independent Android artifact verification — 2026-11-30

Scope: LAB only, simulated funds. CI run [46435362066](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/46435362066), artifact 15387099975.

- Downloaded ZIP: 25,392,959 bytes; SHA-256 36b201daf378f57f6a2a9b10a954ed07e7eb3d35e2624c4aedec67b57fddacec, matches GitHub artifact metadata. ZIP and APK CRC checks pass.
- Extracted APK: 58,271,000 bytes; SHA-256 66609656c3a069983f90e235fd5569f204233a3120c9874dbe4acf622389e18c, matches embedded SHA256SUMS.
- Independently parsed APK v2 signing block, verified signer RSA PKCS#1 v1.5 SHA-256 signature over signed data and recomputed chunked content digest over APK sections. Certificate SHA-256 fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c; matches CI and historical LAB development certificate. Not a production signing identity.
- APK ZIP directly inspected: arm64-v8a, armeabi-v7a, x86, x86_64; SecureStore class marker in DEX.
- CI evidence reports package com.monedamundial.unifiedlab, version 2.0.0, versionCode 1, Android 35 emulator smoke passed; revision ea1bfa393628c41be2a37a9d4296a66e10002847 (distinct from PR head e2b33f8aa9ab36eb2fb31730a312563c9bc59600). Revision resolves in GitHub. CI manifest report shows allowBackup=false; dependency audit report has zero reported vulnerabilities. These reports are not independent dynamic device tests.
- Physical acceptance and confirmation of database backup remain pending. No production, database writes, branch merge, real-money activation, or publication.
