# Independent cryptographic check of V6 laboratory APK — 2026-12-21

Scope: read-only inspection of the exact artifact 17493520622, from successful run 50926967024. No installation or signing operation.

Actual independent local results using Python and cryptography:
- Archive SHA-256: 00ddb1b1412b0373026c193ad4bb0b137c5732d7bfe1bf1217901913a7d35ddf; all 15 entries pass ZIP CRC.
- APK SHA-256: ed962cdc14e60f58dfbab63256cd42a6394243580737a73921cd6421f9708358.
- APK Signing Block scheme v2 and v3 present; each contains one signer and one certificate.
- Independently recalculated chunked APK SHA-256 content digest across the three signed regions (67 chunks): 13c58623b94a14f30df0da1c9f252679f22f2d0d8c16825d7eb1921973cab3b8. Matches both signed digest records.
- RSA 3072-bit PKCS#1 v1.5 SHA-256 signature algorithm 0x0103: verification succeeds for signed-data bytes of both v2 and v3.
- The certificate DER SHA-256 in both schemes is 7bf907f770e7bdf9ece839f7055f19bea69e5a98dd50bcd8465561d382399378, exactly the independently recorded expected certificate; certificate public key matches embedded signer public key.
- Matching APK identity and successful official apksigner verification in CI corroborate local cryptographic checks.

Limitations: this targeted independent inspection is not a replacement for the full Android apksigner verification algorithm; official apksigner is unavailable in the local inspection runtime. The v4 .idsig sidecar was not cryptographically verified locally. No device-side acceptance or live backend validation was performed. The signer is disposable laboratory-only, not a production identity.

Disposition: offline laboratory APK accepted for technical evidence; physical installation remains a separate authorization and device-side review. No production release, real transactions, Supabase changes or updates to main.
