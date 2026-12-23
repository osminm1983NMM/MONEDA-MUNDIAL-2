# ReconcileLAB: isolated emulator acceptance gate
Status: proposal, not executed. No distribution or production acceptance.
Candidate source: f11b746f67d5b3b33273df59f6752bf381b10ab6.
Prior build/inspection: run 51390498927, artifact 17685874923,
SHA-256 402eae3386c1bcad177aab1b18a9dbfccdb9614f25fd020880dd7f84d2c71501.

## Required prerequisites
- Explicit authorization for a fresh protected build and installation solely in a disposable emulator.
- Reuse the pinned protected build and corrected inspector. The earlier binary was not retained.
- Verify fresh binary hash and signature, record certificate fingerprint; never infer owner identity from cryptographic validity.
- Require exact package com.monedamundial.app.reconcilelab and offline demo flags.
- Confirm a supported emulator image, ABI compatibility, hardware acceleration and isolated network before installation. Stop if unavailable.
- No physical device, production credentials, Supabase, real funds or public APK artifact.

## Acceptance sequence
1. Start a clean disposable emulator; confirm exactly one emulator target and no physical device.
2. Disable external networking and verify isolation before starting the application.
3. Install only the freshly inspected binary using explicit emulator serial; verify package and version.
4. Launch the package and verify resumed activity, visible UI and absence of app crash/ANR.
5. Verify expected offline demo screen and navigation using reviewed UI selectors, not assumed coordinates.
6. Verify synthetic-only behavior and no live payment or issuance action. If a selector or fixture is missing, report blocked rather than pass.
7. Recheck APK digest, remove application, terminate emulator, discard binary and emulator data.
8. Retain only sanitized textual evidence; no screenshots with personal data, signing keys, APK or raw logs.

## Boundaries
Smoke checks do not establish signer ownership, hosted HTTPS, production financial correctness, licensing or readiness for distribution. Financial proposal modules are not part of the pinned APK and must not be described as integrated.
