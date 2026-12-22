# V6 concurrent conversion and quote expiry evidence — 21 December 2026 (US Eastern)

GitHub run 50948468475, job 157281693633: success. Authorization commit b7c8f287aab0c49bf65d5fa9dbe5268ac863060a. Runner revision 5ef941391086816472e06019f483cf7af25ad8a8; blob 0e46a3ac748298c7fb638c2079346bea093b527a. Proposal revision 936851c9de52fc63434ec2e481cd539717e7c49c.

Observed job log:
1. Duplicate confirmation encountered actual lock contention.
2. First confirmation committed.
3. Committed confirmation replay left all five tables unchanged.
4. Pool lock wait observed before quote expiry.
5. Expired conversion rejected after pool lock release.
6. Pool rejection preserved all five financial tables.
7. Wallet lock wait observed before quote expiry.
8. Expired conversion rejected after wallet lock release.
9. Wallet rejection preserved all five financial tables.
10. One conversion, four balanced journal entries and conserved assets.

Disposable PostgreSQL 17 network-disabled container, synthetic claims, accounts, rates and balances. Corrected final expiry function used; no hosted service invoked. Final fixture owner balance 9000000 COIN and 11980000 STABLE micro-units; aggregate 70000000 micro-units per asset conserved. These are not production balances.

Artifact 17501176894, 1305 bytes, reported SHA256 f8dd9f1e8234dd268e885dc8bdb900f46c39f5aaed92cabd1988103370e58adf. CI checksum verification passed for image.txt, rpc.log and scope.txt; archive not independently downloaded this turn.

Across runs 50940078030, 50946337961, 50947193005, 50947829736 and 50948468475, 134 planned assertions/controls passed. This is not production or release certification. Next gates: inventory actual Auth and HTTPS integration dependencies, prepare a separately isolated HTTP/TLS/Auth harness with no hosted credentials, and verify client/server contracts, full schema, mobile installation and release conditions. Real payment readiness requires separate technical, legal and operational validation.

Main observed at 061400167e629440a5b8647d685ab21fea72503c. This work did not connect to Supabase or modify actual balances, main or installed application.

https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/50948468475
