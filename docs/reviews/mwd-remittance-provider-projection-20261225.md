# Synthetic provider status observation projection — draft

Historical reference: security/mock-provider-contract-20261019, provider-integration-port.mjs blob 99c67d92fc70ff2419803dbe4c00334db39c7604. Its checkDemoStatus result is a mock observation, not a signed or regulated provider proof. The historical provider modules are absent from the integrated offline Android source and are not imported by this change.

New standalone proposal:
- scripts/proposals/mwd-remittance-provider-status-projection.manual.cjs, blob 98970446387a2cdcd3d346b87ddeada98fb7305c.
- scripts/proposals/check-mwd-remittance-provider-status-projection.manual.cjs, blob 021877486e4b74c042d8a5597ae11fd3c63e263f, seven draft cases, not executed.

The projection consumes only exact mock fixture shapes and a synthetic US:HN:USD:HNL association; checks source principal cents, but the mock has no verified fee, FX rate or HNL payout amount. It produces separate existingOrderState and observedMockStage, never changes either an order or receipt and never authorizes payouts, refunds or ledger postings. The historical provider's completed status is unverified, not paid. No actual provider connected. This is not the regulated provider adapter, not independent evidence, not included in the pinned integrated Android build e3c3a079f47ece2f754dec9cc5dff4ddaa474c00, and no real transactions, personal data, network, database or Supabase changes.

Pending: separate approval for seven isolated cases and independent review of the future actual regulated provider interface and provider-specific verified evidence. No test, compile or user-device installation performed for this proposal.
