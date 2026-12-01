# Existing portfolio client regression — 2026-12-01

Node.js v22.16.0, isolated local workspace. Existing client test file reconstructed from the repository contents and verified with git hash-object: tests/financial/digital-coin-portfolio-client.test.cjs, blob 7bbf2531db4011bf6437197d9236e3f562933105. The five module files and previously present five test files were also inventoried with git hash-object; client module blob 46d70e661f1d253b48dfdbaa3d4cb5ff26fc10e1.

Command executed: `node --test tests/financial/digital-coin-portfolio-client.test.cjs`.

TAP result: 5 passed, 0 failed, 0 skipped, 0 cancelled. Authenticated reads and balance validation; unsafe origins, production and malformed token rejection; invalid schema and duplicate JSON keys, malformed large body and missing cache control; redirected and wrong-origin response rejection; timeout and abort behavior. These are existing client regression tests run against the isolated candidate files, not physical Android or live service acceptance. No database changes or APK rebuild.
