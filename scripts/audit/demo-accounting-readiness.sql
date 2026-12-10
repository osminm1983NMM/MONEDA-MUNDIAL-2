-- Moneda Mundial DEMO only: read-only accounting acceptance gate.
-- Execute as a trusted database operator. Never expose this query as a client RPC.
-- An empty dataset is not evidence of successful accounting.
-- Opening balances must be verified independently before declaring reconciliation complete.
-- Quote matching checks recorded fields, not independent price validity.
-- Exact postings follow the reviewed confirmation function: net output, user and sandbox_pool.
-- The journal account_type does not independently identify an individual owner.
-- No historical opening evidence is inferred from a configured default.
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '10s';
SET LOCAL lock_timeout = '2s';
WITH checks AS (
 SELECT 'transfer_reconciliation' AS control, count(*) AS inspected,
 count(*) FILTER (WHERE structurally_valid IS DISTINCT FROM true OR difference_cents IS DISTINCT FROM 0) AS issues
 FROM mwd_finance_private.demo_transfer_reconciliation_v1
 UNION ALL
 SELECT 'ledger_balance', count(*), count(*) FILTER (WHERE total_debits IS NULL OR total_credits IS NULL OR total_debits <= 0 OR total_credits <= 0
 OR total_debits IS DISTINCT FROM total_credits OR entry_count IS NULL OR entry_count < 2)
 FROM mwd_finance_private.ledger_balance_check
 UNION ALL
 SELECT 'ledger_alerts', count(*), count(*) FILTER (WHERE alert_status IS DISTINCT FROM 'ok')
 FROM mwd_finance_private.demo_ledger_alerts_v1
 UNION ALL
 SELECT 'opening_balance_matches_default', count(*), count(*) FILTER (WHERE audit_status IS DISTINCT FROM 'matches_configured_default' OR difference_from_default_cents IS DISTINCT FROM 0)
 FROM mwd_finance_private.demo_wallet_opening_audit_v1
 UNION ALL
 SELECT 'opening_balance_evidence', count(*), count(*) FILTER (WHERE reconciliation_status IS DISTINCT FROM 'opening_balance_independently_verified')
 FROM mwd_finance_private.demo_wallet_reconciliation_v1
 UNION ALL
 SELECT 'conversion_journal', count(*), count(*) FILTER (
 WHERE entries <> 4 OR assets <> 2 OR NOT balanced_pairs OR NOT expected_assets)
 FROM (
 SELECT c.id, count(j.conversion_id) AS entries, count(DISTINCT j.asset_code) AS assets,
 coalesce(c.from_asset <> c.to_asset
 AND count(*) FILTER (WHERE j.asset_code=c.from_asset)=2
 AND count(*) FILTER (WHERE j.asset_code=c.to_asset)=2,false) AS expected_assets,
 coalesce((SELECT bool_and(pair_valid) FROM (
   SELECT asset_code IS NOT NULL AND count(*)=2 AND count(delta_micro)=2
      AND min(delta_micro)<0 AND max(delta_micro)>0 AND sum(delta_micro)=0 AS pair_valid
   FROM mwd_swap_private.demo_journal j2 WHERE j2.conversion_id=c.id GROUP BY j2.asset_code
 ) pairs),false) AS balanced_pairs
 FROM mwd_swap_private.demo_conversions c
 LEFT JOIN mwd_swap_private.demo_journal j ON j.conversion_id=c.id GROUP BY c.id,c.from_asset,c.to_asset
 ) x
 UNION ALL
 SELECT 'conversion_journal_exact_postings', count(*), count(*) FILTER (WHERE NOT exact_postings)
 FROM (
 SELECT c.id, coalesce(c.amount_in_micro>0 AND c.amount_out_micro>0
 AND c.from_asset<>c.to_asset AND count(j.conversion_id)=4
 AND count(*) FILTER (WHERE j.asset_code=c.from_asset AND j.account_type='user'
 AND j.delta_micro::numeric=-c.amount_in_micro::numeric)=1
 AND count(*) FILTER (WHERE j.asset_code=c.from_asset AND j.account_type='sandbox_pool'
 AND j.delta_micro::numeric=c.amount_in_micro::numeric)=1
 AND count(*) FILTER (WHERE j.asset_code=c.to_asset AND j.account_type='sandbox_pool'
 AND j.delta_micro::numeric=-c.amount_out_micro::numeric)=1
 AND count(*) FILTER (WHERE j.asset_code=c.to_asset AND j.account_type='user'
 AND j.delta_micro::numeric=c.amount_out_micro::numeric)=1,false) AS exact_postings
 FROM mwd_swap_private.demo_conversions c
 LEFT JOIN mwd_swap_private.demo_journal j ON j.conversion_id=c.id
 GROUP BY c.id,c.from_asset,c.to_asset,c.amount_in_micro,c.amount_out_micro
 ) postings
 UNION ALL
 SELECT 'conversion_journal_reference', count(*), count(*) FILTER (
 WHERE j.conversion_id IS NULL OR c.id IS NULL)
 FROM mwd_swap_private.demo_journal j
 LEFT JOIN mwd_swap_private.demo_conversions c ON c.id=j.conversion_id
 UNION ALL
 SELECT 'conversion_quote_match', count(*), count(*) FILTER (
 WHERE q.id IS NULL OR q.status IS DISTINCT FROM 'executed'
 OR c.user_id IS NULL OR c.user_id IS DISTINCT FROM q.user_id
 OR c.from_asset IS NULL OR c.to_asset IS NULL
 OR c.from_asset IS NOT DISTINCT FROM c.to_asset
 OR c.from_asset IS DISTINCT FROM q.from_asset
 OR c.to_asset IS DISTINCT FROM q.to_asset
 OR c.amount_in_micro IS NULL OR c.amount_in_micro <= 0
 OR c.amount_out_micro IS NULL OR c.amount_out_micro <= 0
 OR c.fee_out_micro IS NULL OR c.fee_out_micro < 0
 OR c.stable_per_coin IS NULL OR c.stable_per_coin <= 0
 OR c.amount_in_micro IS DISTINCT FROM q.amount_in_micro
 OR c.amount_out_micro IS DISTINCT FROM q.amount_out_micro
 OR c.fee_out_micro IS DISTINCT FROM q.fee_out_micro
 OR c.stable_per_coin IS DISTINCT FROM q.stable_per_coin)
 FROM mwd_swap_private.demo_conversions c
 LEFT JOIN mwd_swap_private.demo_quotes q ON q.id=c.quote_id
 UNION ALL
 SELECT 'conversion_quote_cardinality', count(*), count(*) FILTER (
 WHERE (status IS NOT DISTINCT FROM 'executed' AND conversion_count<>1)
 OR (status IS DISTINCT FROM 'executed' AND conversion_count<>0))
 FROM (
 SELECT q.id,q.status,count(c.id) AS conversion_count
 FROM mwd_swap_private.demo_quotes q
 LEFT JOIN mwd_swap_private.demo_conversions c ON c.quote_id=q.id
 GROUP BY q.id,q.status
 ) quotes
)
SELECT control, inspected, issues, CASE WHEN inspected=0 THEN 'NO_EVIDENCE' WHEN issues>0 THEN 'REVIEW_REQUIRED' ELSE 'PASS' END AS result
FROM checks ORDER BY control;
COMMIT;
