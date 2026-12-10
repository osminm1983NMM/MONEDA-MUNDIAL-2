-- DEMO only. Read-only opening journal evidence; run as trusted operator.
-- Historical wallets without a contemporaneous journal remain unverified.
-- A matching configured default is not a substitute for original evidence.
-- Exactly one classification per wallet; duplicate references are invalid.
-- The second row counts orphan opening transactions, not wallet validity.
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '10s';
WITH wallets AS (
 SELECT DISTINCT user_id FROM public.mwd_wallets
), candidates AS (
 SELECT w.user_id, t.id AS tx_id,
 CASE WHEN t.id IS NULL THEN false
 WHEN t.transaction_kind IS DISTINCT FROM 'demo_opening'
 OR t.currency_code IS DISTINCT FROM 'MWD'
 OR t.status IS DISTINCT FROM 'posted'
 OR (SELECT count(*) FROM mwd_finance_private.ledger_entries e WHERE e.transaction_id=t.id)<>2
 OR NOT EXISTS (
   SELECT 1 FROM mwd_finance_private.ledger_entries e
   JOIN mwd_finance_private.ledger_accounts a ON a.id=e.account_id
   WHERE e.transaction_id=t.id AND e.entry_side='debit' AND e.amount_minor=1000000
   AND a.account_code='MWD-DEMO-ISSUANCE-OPENING' AND a.owner_user_id IS NULL
   AND a.currency_code='MWD' AND a.account_type='suspense')
 OR NOT EXISTS (
   SELECT 1 FROM mwd_finance_private.ledger_entries e
   JOIN mwd_finance_private.ledger_accounts a ON a.id=e.account_id
   WHERE e.transaction_id=t.id AND e.entry_side='credit' AND e.amount_minor=1000000
   AND a.account_code='MWD-DEMO-USER-'||w.user_id::text AND a.owner_user_id=w.user_id
   AND a.currency_code='MWD' AND a.account_type='customer_liability')
 THEN false
 ELSE true END AS structurally_valid
 FROM wallets w
 LEFT JOIN mwd_finance_private.ledger_transactions t ON t.external_reference='mwd-demo-opening:'||w.user_id::text
), opening AS (
 SELECT user_id,
 CASE WHEN count(tx_id)=0 THEN 'MISSING_OPENING_JOURNAL'
 WHEN count(tx_id)<>1 OR NOT bool_and(structurally_valid) THEN 'INVALID_OPENING_JOURNAL'
 ELSE 'MATCHING_OPENING_JOURNAL' END AS status
 FROM candidates GROUP BY user_id
)
SELECT 'wallets' AS control,count(*) AS inspected,
 count(*) FILTER (WHERE status='MISSING_OPENING_JOURNAL') AS missing,
 count(*) FILTER (WHERE status='INVALID_OPENING_JOURNAL') AS invalid,
 count(*) FILTER (WHERE status='MATCHING_OPENING_JOURNAL') AS matching
 FROM opening
UNION ALL
SELECT 'opening_transactions',count(*),0,
 count(*) FILTER (WHERE NOT EXISTS(SELECT 1 FROM candidates c WHERE c.tx_id=t.id)),0
 FROM mwd_finance_private.ledger_transactions t
 WHERE t.transaction_kind='demo_opening' OR t.external_reference LIKE 'mwd-demo-opening:%';
COMMIT;
