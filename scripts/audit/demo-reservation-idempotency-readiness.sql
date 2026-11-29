-- DEMO only: read-only reserve and idempotency acceptance gate.
-- PASS on existing rows is not proof of concurrent requests or end-to-end withdrawal.
WITH checks AS (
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
)
SELECT control,inspected,issues,CASE WHEN inspected=0 THEN 'NO_EVIDENCE' WHEN issues>0 THEN 'REVIEW_REQUIRED' ELSE 'PASS' END AS result FROM checks ORDER BY control;
