# Independent APK v2 cryptographic check — 2026-12-01

Local APK SHA-256: 66609656c3a069983f90e235fd5569f204233a3120c9874dbe4acf622389e18c; matches archived SHA256SUMS. Archive SHA-256: 36b201daf378f57f6a2a9b10a954ed07e7eb3d35e2624c4aedec67b57fddacec. Emulator record identifies actual PR merge revision ea1bfa393628c41be2a37a9d4296a66e10002847, run 46435362066.

Independent local Python cryptography check: verified RSA PKCS#1 v1.5 SHA-256 (algorithm 0x0103) signature over APK Signature Scheme v2 signed data; matched certificate public key to signer public key; recomputed APK v2 chunked SHA-256 digest over pre-signing-block bytes, central directory, and adjusted EOCD. Digest matched signed digest. Certificate SHA-256 fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c matches CI report. ZIP CRC test returned no corrupt entries. Signed-data parser observed four trailing zero bytes after attributes, accepted only zero trailing bytes. This custom check is narrower than full Android apksigner validation; CI separately reports apksigner v2 verification. Debug certificate only, no production signing or installed-device verification.

No database changes, new compilation or production activation. Recovery backup and isolated restoration remain blocked without a suitable authorized export/restore environment. Physical acceptance of exact revision remains open.
