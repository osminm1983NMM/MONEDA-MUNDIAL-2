# V6 financial RPC fixture evidence — 21 December 2026 (US Eastern)

GitHub run 50946337961, job 157274604954 completed successfully. Authorization commit 744648c4abfc830f004d3dab28ce20388f702119. Runner revision 20239a2e23298d8de5b2ec7ac50d1729caf3a782, blob af1d81eb965fc2e0b07eccc6457ddff1168c562e. Server proposal revision 936851c9de52fc63434ec2e481cd539717e7c49c. The runner extracted the original contribution and transfer function bodies from pinned proposal source and installed them with synthetic Auth, reservation and wallet fixtures. Grants were established for this fixture only.

All twelve NOTICE assertions were observed in actual job logs:
1. anonymous execute denied
2. missing session denied
3. transfer applied
4. identical transfer replay
5. conflicting transfer rejected
6. cross-kind request reuse rejected
7. held funds protected
8. contribution applied
9. identical contribution replay
10. conflicting contribution rejected
11. revoked session cannot replay
12. final balances and ledger invariants

The fixture used PostgreSQL 17 in a disposable network-disabled container. Expected final synthetic balances were 8500 and 11000 cents, reserved funds 2500 cents and exactly two operation records, aggregate balance 19500 cents. This does not certify actual account balances, real authentication, real deployed RPC grants or HTTPS. No concurrency or connected APK tested in this run.

Artifact 17498419526, v6-two-financial-rpc-fixture-evidence, 1452 bytes, reported SHA256 052095c3641e15e25320e9e3b60e64c0b0f9ec3ee6b835c94b7d4527d57e97f2. CI log confirms image.txt, rpc.log and scope.txt checksums passed. Archive not independently downloaded or inspected in this turn.

Combined with prior integrated synthetic assurance run 50940078030, 102 planned assertions/controls passed across two runs, not 102 independent production guarantees. Main observed at 061400167e629440a5b8647d685ab21fea72503c. Next proposed scope: conversion quote and confirmation bodies, followed by concurrency and real Auth/HTTP in a separately authorized isolated environment. No network activation or physical installation authorized by this result.

https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/50946337961
