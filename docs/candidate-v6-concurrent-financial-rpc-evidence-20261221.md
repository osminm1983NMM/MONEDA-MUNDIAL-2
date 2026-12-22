# V6 concurrent financial RPC evidence — 21 December 2026 (US Eastern)

GitHub run 50947829736, job 157279602615: success. Authorization commit 599f906b07f98a0bee953242a0e9edc39d71865f. Runner revision 3496e3e421552e8993a5bc0c1b848c7f72b606f8; blob 0db9206401a04dfb31e7b0dcbd8c3a5adeec3b02. Proposal revision 936851c9de52fc63434ec2e481cd539717e7c49c.

Verified actual job log:
1. transfer-replay observed real lock contention
2. transfer-replay holder committed expected result
3. transfer retry did not debit twice
4. reserve-vs-transfer observed real lock contention
5. reserve-vs-transfer holder committed expected result
6. reserve-vs-transfer rejected after commit
7. competing-debits observed real lock contention
8. competing-debits holder committed expected result
9. competing-debits rejected after commit
10. final ledger, reserve aggregate and balances reconciled

PostgreSQL 17 disposable network-disabled container. Two independent psql processes, observed holder state and lock timeout SQLSTATE 55P03, followed by post-commit retries. Final synthetic balances 7000 and 11000 cents, aggregate reserves 6500 cents, two operation records, aggregate wallet balance 18000 cents; denied request IDs absent. These are fixture results, not production balances.

Artifact 17500489323, 1318 bytes, reported SHA256 3d43964c9861e61d62c64876cd4acb7f78e7d26d597611ba2efd610808b642d7. CI checksum verification passed for image.txt, rpc.log and scope.txt. Archive not independently inspected this turn.

Across four runs 50940078030, 50946337961, 50947193005 and 50947829736, 124 planned checks passed. This is not production certification. Concurrent conversion/expiry during lock waits, actual Auth/HTTPS, complete schema grants and connected application behavior remain separate gates. Main observed at 061400167e629440a5b8647d685ab21fea72503c. No Supabase, actual balances, main or installed application modified by this work.

https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/50947829736
