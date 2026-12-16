# Evidencia integrada — 2026-12-16

Revision validated: e6acf6fdcf40737c206c436822b6d3e22d806a87.
GitHub Actions run: https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/49865044666.
Jobs 153659830564 (12 financial), 153659829996 (7 TLS), 153659830524 (13 mocked mobile), 153659830478 (7 end-to-end). All succeeded: 39 distinct cases in this run, not an additive count of prior reruns.

The end-to-end checks exercise the actual synthetic authorization runtime, verified loopback TLS, and portable async host. They establish four scoped reads, cross-account denial, rejection of invalid credentials, account switching, association revocation, grant expiry and session expiry. No external server, real accounts or financial writes were used.

Separate native offline rehearsal: https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/49862807872, source c29900bf239ecbb6964eaeb3b4b9f3b9932ed948. APK SHA-256 94e3e3cddefa808f8593a07f78edb467b353812a8115acb29f0d6f6036f2bd04; package com.monedamundial.laboffline. This artifact is NOT the end-to-end client and does not include a real server connection. Retained until 2026-12-23 17:51:57 UTC.

Next delivery gate: selectively integrate server-side synthetic runtime into a dedicated server candidate from main, keeping Node/TLS and fixtures out of the mobile binary. Establish a real Android transport compatibility plan and a trusted lab endpoint before a connected rehearsal. Do not bypass certificate validation or replace the installed DEMO. No main merge, Supabase mutation, real-money activation or production release authorized by these results. Physical device acceptance remains outstanding.
