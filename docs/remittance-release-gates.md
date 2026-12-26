# Remittance release gates
- Match server-issued quote, fee, FX, currency and expiry to user confirmation.
- Verify authenticated sender and eligible recipient; never trust client identity.
- Use unique request ID, atomic ledger postings and reconciliation.
- Verify cancellation, refund, payout failure and duplicate submission handling.
- Require licensed settlement partners and applicable compliance review before live funds.
- Validate Android flow and disclosures in isolated DEMO after explicit test authorization.
These gates are pending, not completed. No deployment or production changes.
