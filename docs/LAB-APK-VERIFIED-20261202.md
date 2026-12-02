# Android LAB candidate — 2026-12-02

- Exact push revision: 68d4fc1650a706aa9bc225041505b178577109dd.
- [CI run 46996148465](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/46996148465): preflight, APK and Android API 35 smoke all succeeded; both entry modes and selector reset after force-stop.
- [Verified artifact 15667676635](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/46996148465/artifacts/15667676635) expires 2026-12-09T23:45:51Z. ZIP independently downloaded and checked: 25,393,102 bytes, SHA-256 891f7918ae4ae031bde51c484651fc5b398437dddede6588ebd81df3f26e62ec. ZIP CRC verified.
- Extracted APK: 58,271,516 bytes, SHA-256 27fd9989dd6e9dff9bd66baed716c3ba2359fa40be983a460dbf99e7def30732, matches SHA256SUMS. revision.txt and emulator-validation.txt match push revision and run.
- Independent local cryptographic check of APK v2 RSA PKCS#1 v1.5 SHA-256 (0x0103) verified signed data, signer/certificate public key equality and recomputed chunked content digest. Certificate SHA-256 fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c matches CI; development/debug signing only. This focused check is not a replacement for full Android apksigner, which CI also passed.
- Native ABIs: arm64-v8a, armeabi-v7a, x86, x86_64. SecureStoreModule present in DEX. Archived npm audit reports zero vulnerabilities at build time. Lock digest 642beb2b407e62881095458143c51b0f20e82a54371219ee5db14f2b9947d7eb.
- Restore tooling: 24 comparator and 9 capture synthetic self-checks passed in preflight. No evidence of a complete recoverable database export or independent restore.
- Package com.monedamundial.unifiedlab; do not assume it upgrades legacy DEMO. Physical Samsung acceptance of this exact APK is still pending. Preserve prior data, do not uninstall by default.
- No live-money activation, store publication, main merge, or hosted database changes. Do not declare final production readiness. This documentation-only commit does not change the built executable.
