-- DEMO read-only comparison of current history classification with stricter
-- candidate prerequisites. Returns aggregate counts only; never proves settlement.
-- No writes, no access to auth records, no inference or backfill.
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout='10s';
WITH current_matches AS (
 SELECT o.id AS operation_id,p.id AS payment_id,
   o.kind IS NOT DISTINCT FROM 'transfer' AS transfer_kind,
   o.actor_id IS NOT NULL AND o.actor_id=o.source_user_id AS actor_matches,
   o.source_user_id IS NOT NULL AND o.source_user_id<>p.merchant_user_id AS distinct_payer,
   p.currency_code IS NOT DISTINCT FROM 'MWD' AS demo_currency,
   o.created_at IS NOT NULL AND p.created_at IS NOT NULL AND o.created_at>=p.created_at AS chronology_matches
 FROM public.mwd_operations o JOIN public.mwd_payment_requests p
 ON p.id=o.request_id AND p.merchant_user_id=o.destination_user_id
 AND p.amount_cents=o.amount_cents AND p.status='paid'
), evaluated AS (
 SELECT *, (transfer_kind AND actor_matches AND distinct_payer AND demo_currency AND chronology_matches) IS TRUE AS meets_prerequisites
 FROM current_matches
), multiplicity AS (
 SELECT payment_id,count(DISTINCT operation_id) AS operation_count
 FROM evaluated GROUP BY payment_id
)
SELECT
 count(DISTINCT operation_id) AS historical_history_matches,
 count(DISTINCT operation_id) FILTER (WHERE NOT transfer_kind) AS nontransfer_matches,
 count(DISTINCT operation_id) FILTER (WHERE actor_matches IS DISTINCT FROM true) AS actor_mismatch,
 count(DISTINCT operation_id) FILTER (WHERE distinct_payer IS DISTINCT FROM true) AS payer_mismatch,
 count(DISTINCT operation_id) FILTER (WHERE NOT demo_currency) AS currency_mismatch,
 count(DISTINCT operation_id) FILTER (WHERE chronology_matches IS DISTINCT FROM true) AS chronology_mismatch,
 count(DISTINCT operation_id) FILTER (WHERE NOT meets_prerequisites) AS suspicious_matches,
 (SELECT count(*) FROM multiplicity WHERE operation_count>1) AS multiple_operation_matches,
 count(DISTINCT operation_id) FILTER (WHERE meets_prerequisites) AS plausible_not_proven
FROM evaluated;
COMMIT;
