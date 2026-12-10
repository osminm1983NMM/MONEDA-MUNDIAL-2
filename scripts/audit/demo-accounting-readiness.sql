-- Moneda Mundial DEMO only: read-only accounting acceptance gate.
-- Execute as a trusted database operator. Never expose this query as a client RPC.
-- An empty dataset is not evidence of successful accounting.
-- Opening balances must be verified independently before declaring reconciliation complete.
-- These structural checks do not prove ownership, quote amounts or historical origin.
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '10s';
SET LOCAL lock_timeout = '2s';
WITH checks AS (
 SELECT 'transfer_reconciliation' AS control, count(*) AS inspected,
 count(*) FILTER (WHERE structurally_valid IS DISTINCT FROM true OR difference_cents IS DISTINCT FROM 0) AS issues
 FROM mwd_finance_private.demo_transfer_reconciliation_v1
 UNION ALL
 SELECT 'ledger_balance', count(*), count(*) FILTER (WHERE total_debits IS DISTINCT FROM total_credits OR entry_count < 2)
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
 WHERE entries <> 4 OR assets <> 2 OR NOT balanced_pairs)
 FROM (
 SELECT c.id, count(j.conversion_id) AS entries, count(DISTINCT j.asset_code) AS assets,
 coalesce((SELECT bool_and(pair_valid) FROM (
   SELECT asset_code IS NOT NULL AND count(*)=2 AND count(delta_micro)=2
      AND min(delta_micro)<0 AND max(delta_micro)>0 AND sum(delta_micro)=0 AS pair_valid
   FROM mwd_swap_private.demo_journal j2 WHERE j2.conversion_id=c.id GROUP BY j2.asset_code
 ) pairs),false) AS balanced_pairs
 FROM mwd_swap_private.demo_conversions c
 LEFT JOIN mwd_swap_private.demo_journal j ON j.conversion_id=c.id GROUP BY c.id
 ) x
 UNION ALL
 SELECT 'conversion_journal_reference', count(*), count(*) FILTER (
 WHERE j.conversion_id IS NULL OR c.id IS NULL)
 FROM mwd_swap_private.demo_journal j
 LEFT JOIN mwd_swap_private.demo_conversions c ON c.id=j.conversion_id
)
SELECT control, inspected, issues, CASE WHEN inspected=0 THEN 'NO_EVIDENCE' WHEN issues>0 THEN 'REVIEW_REQUIRED' ELSE 'PASS' END AS result
FROM checks ORDER BY control;
COMMIT;
