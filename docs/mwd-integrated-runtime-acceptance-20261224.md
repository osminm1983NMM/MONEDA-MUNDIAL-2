# Integrated Android DEMO runtime acceptance — 2026-12-24

Draft only. No tests, build, installation, emulator operations or permission changes performed.

## Provenance and prerequisites

- Frozen integrated source: c73178c46383064a19448a3cea8822274f9726dd.
- Integrated display workflow blob: b97a2210105f5b066afcc505582fc16a9ecd9a60.
- Staging script blob: ade82a4668a579df24559337e7a246f8ba43ee4e.
- Corrected build proposal blob: 4ef7041a3feaf9bc51486c50fd62b963bd98dce5. The approval-file path now matches the validation workflow; the validation triggering commit must be an ancestor of the build triggering commit.
- Require successful separately authorized financial validation and protected build, with exact APK SHA-256, signature v2/v3, expected package and restricted manifest. The current build draft does not retain an APK. Any transfer/retention or combined build-runtime session needs its own approved procedure.
- KVM access is unresolved. Use only an administrator-authorized disposable emulator environment with verified isolation, or a separately approved software emulator. Do not bypass access controls or attach a physical device.

## Expected screen evidence (source-derived, not observed)

For the fixed synthetic success fixture, verify all 14 distinct text fragments, allowing ordinary wrapping but no substituted amounts:

1. Moneda Mundial 2.0
2. DEMO — SIN DINERO REAL
3. Remesas USD–HNL
4. DEMO — cotización ficticia; no es oferta ni comprobante de pago.
5. Neto histórico ficticio: USD 0.00
6. Desembolso histórico ficticio bruto: HNL 2500.00
7. Desembolso histórico HNL bruto; recuperación no verificada.
8. Moneda Mundial Digital
9. Cobertura aritmética ficticia: Suficiente
10. Redención pendiente simulada (centavos USD): 1000
11. Coin Wins — nombre provisional
12. Unidades reservadas ficticias: 100
13. DEMO — reservas, precio de mercado y emisión no verificados. Sin conversión ni fondos reales.
14. Sin conexión financiera, sin persistencia y sin comprobantes de pago reales.

Capture accessibility tree and screenshots across the scrollable page, verify text is legible, no overlap or clipping, no production actions or permission prompts, no crash/ANR on launch, scroll, force-stop and relaunch. Compare package identity and exact APK digest with the protected build. A separate negative fixture build would be required to observe the fail-closed screen; do not change the frozen success candidate to manufacture that result. The 12 display logic checks are not a substitute for runtime rendering.

Report incomplete or blocked items as such. No production readiness, payment confirmation, recovery, reserves or market price is inferred. No changes to main, Supabase, balances or installed application.
