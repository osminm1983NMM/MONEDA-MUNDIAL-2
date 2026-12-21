\set ON_ERROR_STOP on
-- Candidate 21 December: manual read-only synthetic reservation reconciliation.
-- Not a migration. No hosted database, real accounts, RPC execution or balance changes.
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '10s';
DO $$
BEGIN
 IF current_database() <> 'mwd_candidate_contract_fixture'
 OR current_setting('mwd.disposable_fixture',true) IS DISTINCT FROM 'candidate-contract-20261220'
 OR current_setting('server_version_num')::int/10000 <> 17
 OR inet_server_addr() IS NOT NULL
 THEN RAISE EXCEPTION 'DISPOSABLE_FIXTURE_REQUIRED'; END IF;
 IF to_regclass('public.mwd_wallets') IS NULL
 OR to_regclass('mwd_pickup_private.demo_mwd_reservations') IS NULL
 OR to_regclass('public.mwd_operations') IS NULL
 THEN RAISE EXCEPTION 'RESERVATION_SCHEMA_MISSING'; END IF;
 IF NOT EXISTS (
  SELECT 1 FROM pg_attribute
  WHERE attrelid='public.mwd_wallets'::regclass AND attname='reserved_cents'
   AND attnum>0 AND NOT attisdropped AND atttypid='bigint'::regtype AND attnotnull
 ) THEN RAISE EXCEPTION 'RESERVED_CENTS_REQUIRED'; END IF;
END $$;
WITH held AS (
 SELECT user_id, sum(amount_cents) AS held_cents
 FROM mwd_pickup_private.demo_mwd_reservations WHERE status='held' GROUP BY user_id
), checks AS (
 SELECT 'wallet_balance_bounds' AS control,count(*) AS inspected,
 count(*) FILTER(WHERE balance_cents IS NULL OR reserved_cents IS NULL OR balance_cents<0 OR reserved_cents<0 OR reserved_cents>balance_cents) AS issues
 FROM public.mwd_wallets
 UNION ALL
 SELECT 'wallet_held_reconciliation',count(*),
 count(*) FILTER(WHERE w.user_id IS NULL OR w.reserved_cents IS DISTINCT FROM coalesce(h.held_cents,0))
 FROM public.mwd_wallets w FULL JOIN held h USING(user_id)
 UNION ALL
 SELECT 'reservation_lifecycle',count(*),
 count(*) FILTER(WHERE user_id IS NULL OR request_id IS NULL OR currency_code IS DISTINCT FROM 'MWD'
 OR amount_cents IS NULL OR amount_cents NOT BETWEEN 100 AND 100000 OR status IS NULL OR status NOT IN ('held','cancelled','expired')
 OR created_at IS NULL OR expires_at IS NULL OR expires_at<=created_at
 OR (status='held' AND (released_at IS NOT NULL OR expires_at<=transaction_timestamp()))
 OR (status IN ('cancelled','expired') AND (released_at IS NULL OR released_at<created_at))
 OR (status='expired' AND released_at<expires_at))
 FROM mwd_pickup_private.demo_mwd_reservations
 UNION ALL
 SELECT 'reservation_request_uniqueness',count(*),count(*) FILTER(WHERE copies<>1 OR user_id IS NULL OR request_id IS NULL)
 FROM (SELECT user_id,request_id,count(*) AS copies FROM mwd_pickup_private.demo_mwd_reservations GROUP BY user_id,request_id) r
 UNION ALL
 SELECT 'operation_request_uniqueness',count(*),count(*) FILTER(WHERE copies<>1 OR actor_id IS NULL OR request_id IS NULL)
 FROM (SELECT actor_id,request_id,count(*) AS copies FROM public.mwd_operations GROUP BY actor_id,request_id) o
 UNION ALL
 SELECT 'reservation_owner_exists',count(*),count(*) FILTER(WHERE w.user_id IS NULL)
 FROM mwd_pickup_private.demo_mwd_reservations r LEFT JOIN public.mwd_wallets w ON w.user_id=r.user_id
 UNION ALL
 SELECT 'synthetic_two_wallets',count(*),CASE WHEN count(*)>=2 THEN 0 ELSE 1 END FROM public.mwd_wallets
 UNION ALL
 SELECT 'held_reservation_evidence',count(*),0 FROM mwd_pickup_private.demo_mwd_reservations WHERE status='held'
 UNION ALL
 SELECT 'released_reservation_evidence',count(*),0 FROM mwd_pickup_private.demo_mwd_reservations WHERE status IN ('cancelled','expired')
), results AS (
 SELECT *,CASE WHEN issues>0 THEN 'REVIEW_REQUIRED' WHEN inspected=0 THEN 'NO_EVIDENCE' ELSE 'PASS' END AS result FROM checks
)
SELECT bool_and(result='PASS') AS reconciliation_ok,
 jsonb_agg(jsonb_build_object('control',control,'inspected',inspected,'issues',issues,'result',result) ORDER BY control)::text AS summary
 FROM results
\gset
\echo :summary
ROLLBACK;
\if :reconciliation_ok
 \echo 'Synthetic row invariants passed. Functional authorization and concurrency remain unverified.'
\else
 DO $$ BEGIN RAISE EXCEPTION 'RESERVATION_RECONCILIATION_NOT_READY'; END $$;
\endif
