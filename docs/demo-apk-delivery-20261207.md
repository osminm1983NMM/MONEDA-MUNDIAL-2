# DEMO APK delivery evidence — 2026-12-07

Status: emulator-verified candidate; physical-device and functional acceptance pending. Not a production release. Fictional DEMO only.

## Immutable candidate

- Source revision: `369906a3bf2dc35e48f0f488f3089538cc909379`
- Source branch: `integration/demo-lab-sdk54-audited-20261207`
- [Successful Actions run #4, attempt 1](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47936728324)
- [Final validated artifact](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47936728324/artifacts/16113342393), ID 16113342393; expires 2026-12-14 22:51:54 UTC.
- Package: `com.monedamundial.unifiedlab`; development-signed.
- ZIP bytes: 25395494; SHA-256: `d67661059628234c81cb7e55633c58d80364f8a66913c412af03192a857b70dc`
- APK: `MonedaMundial-LAB-Unificado.apk`; 58276604 bytes; SHA-256: `22bbdc66d844c4518c3613f0140087a016756728be8eed2cc7fd8726baa79bd7`
- Dependency lock SHA-256: `40ee8c45d7abaf48981bd3cea272bbba872014611e134e01ae2a8a961e0ced60`

## Verified evidence

- GitHub reports success for preflight, apk and smoke jobs. CI reports signature and manifest checks passed, zero reported npm dependency vulnerabilities at build time, and successful Android API 35 emulator checks of both mode entry screens and selector reset after force-stop.
- Final ZIP downloaded; SHA-256 matched GitHub artifact metadata. Archive CRC check passed. APK bytes matched the checksum in the archive and the workflow log. Embedded revision and emulator-validation metadata match run #4, attempt 1.
- Retain the original ZIP and its evidence privately before expiry. Do not use the internal unvalidated artifact. Do not rebuild just to repeat an already successful run.
- CI warning: Node 20-based checkout/upload/download actions are deprecated; review upgrade in a separate maintenance branch, not by altering the validated candidate.

## Pending gates (not executed here)

1. Owner-authorized physical Samsung installation of this exact APK. Preserve existing installation/data; if signature or package conflict occurs, stop rather than uninstall or clear data blindly.
2. Owner-authorized DEMO functional acceptance: accounts A/B, authentication, balances and refresh, transfers with fictional credits, history, reservations read-only, account isolation, duplicate-request protection, logout and error handling. Record results privately without credentials or account data.
3. Separate recovery rehearsal per [recovery checklist](demo-recovery-acceptance-checklist.md); no live restoration or destructive database operation authorized by this record.
4. No production promotion or real-money transfer until separate security, regulatory and operational gates are satisfied.

This documentation branch intentionally leaves the exact validated candidate and main unchanged.