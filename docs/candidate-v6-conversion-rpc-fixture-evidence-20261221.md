# V6 conversion RPC fixture — verified 21 December 2026 (US Eastern)

GitHub run 50947193005, job 157277467664: completed successfully. Authorization commit 6dcd638ad126ed898c353d628c576d0da1cd726d. Runner revision 9363cf3dcf2b5ec298dd89e5aca74ac12c490d37; blob 9f22503b21dd1401a2d33de760548d363b097e8b. Proposal source 936851c9de52fc63434ec2e481cd539717e7c49c. The runner extracts both conversion RPCs and installs the reviewed final-expiry correction in a disposable PostgreSQL 17 cluster with network disabled.

Observed twelve NOTICE assertions:
1. anonymous quote denied
2. missing session denied
3. exact forward quote and simulated fee
4. quote replay identical
5. conflicting quote denied
6. forward conversion confirmed
7. confirmation replay identical
8. reverse quote and conversion
9. insufficient user balance rejected
10. expired quote rejected
11. foreign quote rejected
12. final journal and per-asset conservation

Synthetic rate: two STABLE per COIN; fee 100 basis points, not production parameters. Forward 1,000,000 COIN micro-units produces 1,980,000 STABLE micro-units net; reverse 1,000,000 STABLE micro-units produces 495,000 COIN micro-units net. Final owner balances 9,495,000 COIN and 10,980,000 STABLE micro-units; eight balanced journal rows for two conversions; aggregate conservation of 70,000,000 micro-units for each asset. No real rates, funds, Auth API, HTTPS or actual deployed schema verified. Simulated preseeded accounts only; lock-wait expiry and concurrent conversion behavior not exercised by this run.

Artifact 17500348612, 1438 bytes, reported SHA256 fd7f155fe59335b564d8b31dfe6e059a367974ea992fc8911cfab88708b4167c. CI checksum validation passed for image.txt, rpc.log and scope.txt; archive not independently inspected.

Combined runs 50940078030, 50946337961 and 50947193005: 114 passed planned assertions/controls, not production certification. Main observed at 061400167e629440a5b8647d685ab21fea72503c. No Supabase, installed application, production balances or main modifications performed. Next gate: concurrent financial operations and expiry while waiting for locks, then isolated client/server integration. Separate authorization required for new execution.

https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/50947193005
