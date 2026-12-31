# Remittance protected internal build — blocked by fresh audit, 2026-12-31

Official [run 52985102664](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/52985102664), job 164053548652, first attempt: **failure**. Owner-authorized compile/sign/static inspection only. Source candidate `97ff1913d9e46ee1618490ccd5bf0ae3a99f70a0`, source tree `56fdc4fa7bf4c1744cd2e2e21679a49d3b8cf6dd`; activation `9feb47726c61abbf9e5c2d081e354ccaaf8e08fa`. Package blob `0c1e8693590d1c3dc5208d15571f6bbe35647cc4` and lock blob `ca9d2c51ca4e07ed9cf4c9ed17add4b9cb10bc76`.

- Approval and official source-only evidence verified; exact source gate passed: 59 pinned files, 43 reachable application modules, 53 planned UI cases, 32 historical synthetic cases. No new financial or Android runtime cases.
- npm ci --ignore-scripts installed 726 dependency packages in temporary clone. The fresh `npm audit --package-lock-only --omit=dev --audit-level=low` reported 12 vulnerabilities (10 moderate, 2 high), then returned exit 1.
- Stop occurred before npm rebuild, dependency adapter, Expo prebuild, Gradle, APK signing or inspection. No APK built/installed/published/uploaded, zero workflow artifacts. Main, Supabase and balances not touched.
- A prior audit of the exact package/lock was successful, but the current registry audit differs. This is a new finding at review time, not evidence that the remittance source code caused it. Do not bypass the gate, force audit fix, or assume a package is safe from the version alone.

## Direct package groups reported by npm and exact installed instances

| Group | Audited range | Versions in pinned lock | Candidate query (NOT verified available or safe) |
|---|---|---|---|
| glob | 9.2.0–15.0.13 | 14.0.6 (7.2.3 also installed, outside this report's stated range) | stable 15.0.14+ |
| js-yaml | 3.0.0–3.15.2, 4.0.0–4.3.2 | 3.15.2, 4.3.2 | stable 3.15.3+, 4.3.3+ |
| ws | 6.0.0–6.2.8, 7.0.0–7.5.15, 8.0.0–8.23.3 | 6.2.7, 7.5.14, 8.23.0 | stable 6.2.9+, 7.5.16+, 8.23.4+ |

The 12 report entries include transitive dependents of direct groups; they are not 12 independently proven defects in our app. npm suggests a forced Expo 58.1.5 upgrade for glob, which is a breaking change; do not apply automatically. The current SDK54 candidate needs separately reviewed glob call sites/engine/API compatibility, same-major js-yaml/ws handling, lock-only reconstruction and zero fresh audit findings. No claim that query floors exist or fix all findings.

A dormant metadata probe is prepared separately, with source/lock exact checks and six version queries; it must not run until separately authorized and wrapped. No changes to package.json/lock, source pins, original UI runtime or production.
