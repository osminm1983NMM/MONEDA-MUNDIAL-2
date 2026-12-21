\set ON_ERROR_STOP on
-- Manual synthetic constraint rehearsal only; no RPC, hosted database or real balances.
BEGIN;
SET LOCAL statement_timeout = '10s';
DO $$
DECLARE
 violated text;
BEGIN
 IF current_database() <> 'mwd_candidate_contract_fixture'
 OR current_setting('mwd.disposable_fixture',true) IS DISTINCT FROM 'candidate-contract-20261220'
 OR current_setting('server_version_num')::int/10000 <> 17
 OR inet_server_addr() IS NOT NULL
 THEN RAISE EXCEPTION 'DISPOSABLE_FIXTURE_REQUIRED'; END IF;
 IF (SELECT count(*) FROM public.mwd_operations) <> 1 OR
    (SELECT count(*) FROM mwd_pickup_private.demo_mwd_reservations) <> 3
 THEN RAISE EXCEPTION 'UNEXPECTED_FIXTURE_BASELINE'; END IF;
 -- A new operation UUID must not bypass the original actor/request key.
 BEGIN
   INSERT INTO public.mwd_operations
     SELECT '00000000-0000-4000-8000-000000000102'::uuid,actor_id,request_id,kind,
            source_user_id,destination_user_id,amount_cents,created_at
     FROM public.mwd_operations;
   RAISE EXCEPTION 'DUPLICATE_OPERATION_ACCEPTED';
 EXCEPTION WHEN unique_violation THEN
   GET STACKED DIAGNOSTICS violated = CONSTRAINT_NAME;
   IF violated <> 'mwd_operations_actor_id_request_id_key'
   THEN RAISE EXCEPTION 'WRONG_OPERATION_CONSTRAINT: %',violated; END IF;
 END;
 -- A changed amount cannot circumvent reservation request uniqueness.
 BEGIN
   INSERT INTO mwd_pickup_private.demo_mwd_reservations
     SELECT '00000000-0000-4000-8000-000000000304'::uuid,user_id,request_id,
            amount_cents+1,currency_code,status,created_at,expires_at,released_at
     FROM mwd_pickup_private.demo_mwd_reservations WHERE status='held';
   RAISE EXCEPTION 'DUPLICATE_RESERVATION_ACCEPTED';
 EXCEPTION WHEN unique_violation THEN
   GET STACKED DIAGNOSTICS violated = CONSTRAINT_NAME;
   IF violated <> 'demo_mwd_reservations_user_id_request_id_key'
   THEN RAISE EXCEPTION 'WRONG_RESERVATION_CONSTRAINT: %',violated; END IF;
 END;
 IF (SELECT count(*) FROM public.mwd_operations) <> 1 OR
    (SELECT count(*) FROM mwd_pickup_private.demo_mwd_reservations) <> 3
 THEN RAISE EXCEPTION 'DUPLICATE_ROWS_REMAIN'; END IF;
END $$;
ROLLBACK;
\echo 'Synthetic duplicate-key constraints rejected both insertions; RPC idempotency remains unverified.'
