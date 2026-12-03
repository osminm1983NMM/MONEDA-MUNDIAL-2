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
COMMIT;
