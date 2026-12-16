-- DEMO accounting review, draft. No migration and no client RPC.
-- Source controls: historical revision bda9e9fac115ffe36b8a247e81097494129b43ce.
-- Run only with explicit authorization, as a trusted operator, against
-- a disposable fixture or a separately authorized DEMO snapshot.
-- One consistent transaction snapshot; no personal identifiers returned.
-- Any missing relation/column aborts the query: never interpret that as PASS.
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '30s';
SET LOCAL lock_timeout = '3s';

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
 SELECT 'conversion_journal', count(*), count(*) FILTER (WHERE entries <> 4 OR NOT balanced)
 FROM (
 SELECT c.id, count(j.conversion_id) AS entries,
 coalesce((SELECT bool_and(s=0) FROM (SELECT sum(j2.delta_micro) AS s FROM mwd_swap_private.demo_journal j2 WHERE j2.conversion_id=c.id GROUP BY j2.asset_code) t),false) AS balanced
 FROM mwd_swap_private.demo_conversions c LEFT JOIN mwd_swap_private.demo_journal j ON j.conversion_id=c.id GROUP BY c.id
 ) x
 UNION ALL
 SELECT 'wallet_reservation_reconciliation' AS control,count(*) AS inspected,
 count(*) FILTER (WHERE reconciliation_status IS DISTINCT FROM 'OK' OR overdue_count IS DISTINCT FROM 0 OR reserved_cents IS DISTINCT FROM journal_held_cents OR available_cents IS DISTINCT FROM balance_cents-reserved_cents) AS issues
 FROM mwd_pickup_private.demo_mwd_reservation_reconciliation_v1
 UNION ALL
 SELECT 'operation_request_uniqueness',count(*),count(*) FILTER (WHERE copies<>1 OR actor_id IS NULL OR request_id IS NULL)
 FROM (SELECT actor_id,request_id,count(*) AS copies FROM public.mwd_operations GROUP BY actor_id,request_id) o
 UNION ALL
 SELECT 'reservation_request_uniqueness',count(*),count(*) FILTER (WHERE copies<>1 OR user_id IS NULL OR request_id IS NULL)
 FROM (SELECT user_id,request_id,count(*) AS copies FROM mwd_pickup_private.demo_mwd_reservations GROUP BY user_id,request_id) r
 UNION ALL
 SELECT 'reservation_lifecycle',count(*),count(*) FILTER (WHERE status IS NULL OR status NOT IN ('held','cancelled','expired') OR amount_cents IS NULL OR amount_cents NOT BETWEEN 100 AND 100000 OR expires_at IS NULL OR created_at IS NULL OR expires_at<=created_at OR (status='held' AND (released_at IS NOT NULL OR expires_at<=statement_timestamp())) OR (status IN ('cancelled','expired') AND (released_at IS NULL OR released_at<created_at)))
 FROM mwd_pickup_private.demo_mwd_reservations
 UNION ALL
 SELECT 'wallet_amount_bounds',count(*),
 count(*) FILTER (WHERE balance_cents IS NULL OR reserved_cents IS NULL
   OR balance_cents<0 OR reserved_cents<0 OR reserved_cents>balance_cents)
 FROM public.mwd_wallets
 UNION ALL
 SELECT 'wallet_opening_view_count', count(*),
 CASE WHEN count(*)=(SELECT count(*) FROM mwd_finance_private.demo_wallet_reconciliation_v1)
      THEN 0 ELSE 1 END::bigint
 FROM public.mwd_wallets
 UNION ALL
 SELECT 'wallet_reservation_view_count',count(*),
 CASE WHEN count(*)=(SELECT count(*) FROM mwd_pickup_private.demo_mwd_reservation_reconciliation_v1)
      THEN 0 ELSE 1 END::bigint
 FROM public.mwd_wallets
), results AS (
 SELECT control,inspected,issues,
 CASE WHEN issues>0 THEN 'REVIEW_REQUIRED'
      WHEN inspected=0 THEN 'NO_EVIDENCE'
      ELSE 'PASS' END AS result
 FROM checks
)
SELECT control,inspected,issues,result
FROM results
UNION ALL
SELECT 'OVERALL_OBSERVED_DATA',count(*),
 count(*) FILTER (WHERE result<>'PASS'),
 CASE WHEN bool_and(result='PASS') THEN 'OBSERVED_DATA_PASS'
      ELSE 'NOT_CLEARED' END
FROM results
ORDER BY control;

ROLLBACK;
-- Aggregate counts do not prove row-by-row coverage; PASS is restricted
-- to the observed controls. Independent opening evidence, concurrent
-- idempotency/atomicity tests, and server authorization remain separate.
