# Converged offline Android DEMO protected build — evidence, 2026-12-26

Verified completed GitHub Actions run [51984652809](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/51984652809), job 160728830474: success. Frozen source `2b0570fff38fd1dcca15fd88ddd8da0a0ea6908c`; owner-approved workflow marker commit `7839c39f537b39bd066ac4aea1706ce143b72404`.

## Direct log observations

- npm lockfile production dependency audit: 0 vulnerabilities reported at the time; does not certify whole-app security.
- Gradle BUILD SUCCESSFUL in 4m 43s.
- APK package `com.monedamundial.app.reconcilelab`, version 2.0.0, 34,528,031 bytes.
- APK SHA-256 `d0798c36a73b72114a5b7fb7c49b74d560bc3ad081b3ac67d2f63bb62afcc53b`.
- Manifest SHA-256 `d3c7e50f482e01e8bc39055b0919a2b702d81db2a3e1126d2adb50d7d4186ab1`.
- One ephemeral internal signer, signature schemes v2 and v3 verified; v3.1 and v3.2 not verified/used. Not a production signer.
- Static inspector: archive integrity and JS bundle verified; 14 native libraries for each architecture arm64-v8a and x86_64. Allowlist only VIBRATE and package-local DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION; no INTERNET permission.
- Build output and signer were discarded within the disposable job. No artifact upload, publication, installation, production or runtime acceptance.

## Runtime gate

Alternate API35 diagnostic retry run [51985136044](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/51985136044) was still active at this observation. Original alternate attempt stopped before boot on a shell syntax error, now corrected. Previous default AVD booted but phone service not found; no isolation waiver.

Draft runtime harness contains exactly 19 UI checks. The orchestration draft created in commit `b50cebed17327951991a7595ef6299eae35d8265` is syntax-checked only; it requires both exact predecessor jobs to succeed, a separate owner approval marker, a new isolated AVD network preflight before any temporary rebuild, static inspection, and another network preflight before temporary install. No runtime workflow or authorization marker created in this turn. No claim that the 19 checks passed.

The 37 separate synthetic financial/local cases remain independent evidence. No hosted Supabase, balances, primary branch, or installed Samsung app modified. This offline candidate does not certify real remittances, digital issuance, or production-connected pillars.
