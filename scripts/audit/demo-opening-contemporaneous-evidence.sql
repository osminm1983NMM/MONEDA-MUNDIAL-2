-- DEMO ONLY. Read-only accounting evidence diagnostic for trusted operators.
-- No user identifiers or individual balances in output. Never expose as client RPC.
-- The transaction and entry timestamps must match wallet creation because the
-- proposed opening trigger uses the same transaction with now() defaults.
-- Matching evidence is a necessary check, not independent proof against tampering.
-- Historical wallets without original evidence stay unverified; no backfill.
WITH evidence AS (
 SELECT w.user_id, w.balance_cents, r.implied_opening_cents, t.id AS journal_id,
 CASE WHEN t.id IS NULL THEN 'missing_opening_journal'
 WHEN t.transaction_kind IS DISTINCT FROM 'demo_opening'
   OR t.currency_code IS DISTINCT FROM 'MWD' OR t.status IS DISTINCT FROM 'posted'
   OR t.created_at IS DISTINCT FROM w.created_at
   OR (SELECT count(*) FROM mwd_finance_private.ledger_entries e WHERE e.transaction_id=t.id)<>2
   OR NOT EXISTS(SELECT 1 FROM mwd_finance_private.ledger_entries e JOIN mwd_finance_private.ledger_accounts a ON a.id=e.account_id WHERE e.transaction_id=t.id AND e.entry_side='debit' AND e.amount_minor=1000000 AND e.created_at=t.created_at AND a.account_code='MWD-DEMO-ISSUANCE-OPENING' AND a.owner_user_id IS NULL AND a.currency_code='MWD' AND a.account_type='suspense')
   OR NOT EXISTS(SELECT 1 FROM mwd_finance_private.ledger_entries e JOIN mwd_finance_private.ledger_accounts a ON a.id=e.account_id WHERE e.transaction_id=t.id AND e.entry_side='credit' AND e.amount_minor=1000000 AND e.created_at=t.created_at AND a.account_code='MWD-DEMO-USER-'||w.user_id::text AND a.owner_user_id=w.user_id AND a.currency_code='MWD' AND a.account_type='customer_liability')
 THEN 'invalid_opening_journal'
 WHEN r.user_id IS NULL OR r.implied_opening_cents IS DISTINCT FROM 1000000::bigint THEN 'balance_not_reconciled'
 ELSE 'matching_opening_evidence' END AS result
 FROM public.mwd_wallets w LEFT JOIN mwd_finance_private.demo_wallet_reconciliation_v1 r ON r.user_id=w.user_id
 LEFT JOIN mwd_finance_private.ledger_transactions t ON t.external_reference='mwd-demo-opening:'||w.user_id::text
 )
 SELECT result,count(*) AS wallets FROM evidence GROUP BY result ORDER BY result;
-- An empty output is NO_EVIDENCE, never PASS.
-- Live DEMO read-only baseline on 2026-11-30: missing_opening_journal=5.
-- Positive path and timing assumptions require isolated fixture before deployment.
