-- Read-only DEMO aggregate candidate search. Not proof of historical settlement.
-- Never backfill a settlement from these counts. No identifiers or amounts returned.
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
WITH candidates AS (
 SELECT p.id, count(o.id) AS candidate_count
 FROM public.mwd_payment_requests p
 LEFT JOIN public.mwd_operations o ON o.request_id=p.id
   AND o.kind='transfer' AND o.actor_id=o.source_user_id
   AND o.destination_user_id=p.merchant_user_id
   AND o.amount_cents=p.amount_cents AND o.source_user_id<>p.merchant_user_id
 WHERE p.status='paid' AND p.currency_code='MWD'
 GROUP BY p.id
)
SELECT count(*) AS historical_paid_mwd,
 count(*) FILTER (WHERE candidate_count=0) AS no_candidate,
 count(*) FILTER (WHERE candidate_count=1) AS one_candidate_not_proven,
 count(*) FILTER (WHERE candidate_count>1) AS multiple_candidates
FROM candidates;
-- Supplemental ledger and chronology check. The ledger view checks posted
-- status, two entries and equal debit/credit amounts, not payment provenance.
WITH candidates AS (
 SELECT p.id AS payment_id,p.created_at AS payment_created,o.id AS operation_id,o.created_at AS operation_created
 FROM public.mwd_payment_requests p
 JOIN public.mwd_operations o ON o.request_id=p.id
 AND o.kind='transfer' AND o.actor_id=o.source_user_id
 AND o.destination_user_id=p.merchant_user_id
 AND o.amount_cents=p.amount_cents AND o.source_user_id<>p.merchant_user_id
 WHERE p.status='paid' AND p.currency_code='MWD'
), checked AS (
 SELECT c.*, (SELECT count(*) FROM mwd_finance_private.demo_ledger_alerts_v1 a
 WHERE a.operation_id=c.operation_id) AS audit_rows,
 (SELECT count(*) FROM mwd_finance_private.demo_ledger_alerts_v1 a
 WHERE a.operation_id=c.operation_id AND a.alert_status='ok') AS audit_ok
 FROM candidates c
)
SELECT count(*) AS candidate_pairs,
 count(DISTINCT payment_id) AS distinct_payments,
 count(DISTINCT operation_id) AS distinct_operations,
 count(*) FILTER (WHERE operation_created>=payment_created) AS chronological_match,
 count(*) FILTER (WHERE audit_rows=1 AND audit_ok=1) AS balanced_ledger,
 count(*) FILTER (WHERE audit_rows<>1 OR audit_ok<>1) AS ledger_review_required
FROM checked;
COMMIT;
