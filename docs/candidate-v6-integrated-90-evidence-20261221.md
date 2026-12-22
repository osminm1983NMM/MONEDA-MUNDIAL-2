# V6 integrated synthetic assurance — 21 December 2026 (US Eastern)
Status: PASS — 90 planned checks, not production acceptance.

- Run 50940078030, job 157253705039: success.
- Authorized workflow event commit b893882f611b4eb17474329025e37add3fa6a56e.
- Financial checkout 3a03038e695189315ac5bd06d2b8015d41bb7048; historical JavaScript source 54e8bfe4953022024da5f2345dfd8714b3200aa4.
- Seven source/test blob matches verified by CI against V6 application source 99544f75f5f33186ddeb20d37ca0f7575b8a8789.
- V6 APK reference hash ed962cdc14e60f58dfbab63256cd42a6394243580737a73921cd6421f9708358; APK not executed by this run.
- 60/60 JavaScript tests; zero failed, cancelled, skipped or todo.
- 12 accounting controls passed at baseline and restoration; intentional held-reservation mismatch detected and rejected as expected; transfer replay and duplicate rejection exercised.
- 18/18 catalogue fixture assertions passed; 19 PASS-prefixed lines including summary. No production RPC called.
- Independent downloaded archive verification: artifact 17496454382, 5758 bytes, SHA256 070ec227df062faab3eb572701dfeffbb146c7fb253b56e4d865516539b2a07a matches metadata; all eight ZIP entries CRC passed, seven internal SHA256SUMS entries independently matched; V6 linkage and summary read directly.
- Node image sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e; PostgreSQL image sha256:b05ed042e6779f57c6a9b67eb475035c254a7ac8b6dfb1280491aa5bd83da3b8.

Scope: synthetic financial logic, accounting fixtures, and catalogue-detector behavior, not actual deployed server permissions, real authentication, connected API, physical installation or real-money capability. A separate V6 offline emulator run previously passed. This evidence does not authorize physical installation or network activation. Main observed at 061400167e629440a5b8647d685ab21fea72503c. No Supabase, actual balances or installed app touched.

Run: https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/50940078030
