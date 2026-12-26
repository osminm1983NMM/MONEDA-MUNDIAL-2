# Android DEMO candidate — release gates

All checks below are pending execution and authorization. No production operations.

- Verify authenticated navigation and logout for remittance, Pay, Nexus, Intelligence and existing Coin/Digital conversion.
- Remittance: invalid beneficiary, exact cents, rate change, edit preservation, no submission.
- Pay: phone/email normalization, invalid amount, draft invalidation, no transfer RPC.
- Nexus: invalid amount, expiry, no external notification or debit.
- Intelligence: budget deficit, savings gap, zero inputs, invalid months, no financial action.
- Verify existing conversion behavior and unchanged backend contracts.
- Compile isolated Android candidate; inspect signature and permissions; validate on emulator only with authorization.
- No merge, deployment or live funds until separate approval and applicable compliance gates.
