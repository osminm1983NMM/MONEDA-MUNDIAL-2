'use strict';
// Generate a rollback-only SQL rehearsal. Does not connect to PostgreSQL.
// Run only after approval of synthetic tests, using a fresh disposable fixture
// with the reservation schema, session helper, reviewed transfer and test users.
const fs = require('node:fs');
const path = require('node:path');
const file = path.resolve(__dirname, '../docs/proposals/demo-receipt-hosted-review-only-20261208.sql');
const proposal = fs.readFileSync(file, 'utf8');
const marker = '-- The following intended transaction body must be reviewed and packaged separately.';
const end = '-- Deliberately roll back even if the review blocker is removed in a rehearsal.';
if (proposal.split(marker).length !== 2 || proposal.split(end).length !== 2 ||
    !proposal.includes("RAISE EXCEPTION 'MWD_RECEIPT_HOSTED_PROPOSAL_NOT_APPROVED'") ||
    !proposal.trim().endsWith('ROLLBACK;')) throw Error('UNREVIEWED_PROPOSAL_FORMAT');
const body = proposal.split(marker)[1].split(end)[0];
if (/^\s*(COMMIT|ROLLBACK|BEGIN\s*;)\s*;?\s*$/im.test(body)) throw Error('UNEXPECTED_TRANSACTION_BOUNDARY');
process.stdout.write(String.raw`\set ON_ERROR_STOP on
BEGIN;
DO $fixture$
BEGIN
 IF current_database() <> 'mwd_demo_isolated'
 OR shobj_description((SELECT oid FROM pg_database WHERE datname=current_database()), 'pg_database')
 IS DISTINCT FROM 'MWD_DISPOSABLE_CONCURRENCY_TEST_ONLY'
 THEN RAISE EXCEPTION 'DISPOSABLE_DATABASE_REQUIRED'; END IF;
 IF EXISTS(SELECT 1 FROM public.mwd_operations)
 OR EXISTS(SELECT 1 FROM public.mwd_payment_requests)
 THEN RAISE EXCEPTION 'EMPTY_SYNTHETIC_OPERATIONS_REQUIRED'; END IF;
END $fixture$;
-- Seed a historical paid request and a coincident synthetic movement.
INSERT INTO public.mwd_payment_requests(id,merchant_user_id,amount_cents,status)
 VALUES('40000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000002',1000,'paid');
INSERT INTO public.mwd_operations(actor_id,request_id,kind,source_user_id,destination_user_id,amount_cents)
 VALUES('00000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000003','transfer','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002',1000);
` + body + String.raw`
-- New payment and a second pending request whose reference collides with a transfer.
INSERT INTO public.mwd_payment_requests(id,merchant_user_id,amount_cents)
 VALUES('40000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002',1000),
       ('40000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002',1000);
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000001',true);
SELECT set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000001"}',true);
-- Reserve 9,500 out of 10,000 cents, leaving only 500 available.
SELECT mwd_pickup_private.reserve_mwd_demo_v1('00000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',9500);
SET LOCAL ROLE authenticated;
DO $reserved$
BEGIN
 BEGIN
  PERFORM public.mwd_pay_merchant_demo('40000000-0000-4000-8000-000000000001');
  RAISE EXCEPTION 'RESERVED_BALANCE_SPENT';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM <> 'Saldo ficticio disponible insuficiente' THEN RAISE; END IF;
 END;
END $reserved$;
RESET ROLE;
SELECT mwd_pickup_private.release_mwd_demo_v1(user_id,id,'cancelled') FROM mwd_pickup_private.demo_mwd_reservations;
SET LOCAL ROLE authenticated;
DO $checks$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(public.mwd_history_receipts_v2_demo()) e(item)
 WHERE item->>'receipt_status'='legacy_unverified')
 THEN RAISE EXCEPTION 'HISTORICAL_CLASSIFICATION_MISSING'; END IF;
 IF public.mwd_pay_merchant_demo('40000000-0000-4000-8000-000000000001')->>'status' IS DISTINCT FROM 'ok'
 THEN RAISE EXCEPTION 'PAYMENT_FAILED'; END IF;
 IF public.mwd_pay_merchant_demo('40000000-0000-4000-8000-000000000001')->>'status' IS DISTINCT FROM 'already_processed'
 THEN RAISE EXCEPTION 'RETRY_FAILED'; END IF;
 IF public.mwd_transfer_demo('TEST-2',1000,'40000000-0000-4000-8000-000000000002')->>'status' IS DISTINCT FROM 'ok'
 THEN RAISE EXCEPTION 'COLLISION_FIXTURE_FAILED'; END IF;
 BEGIN
  PERFORM public.mwd_pay_merchant_demo('40000000-0000-4000-8000-000000000002');
  RAISE EXCEPTION 'COLLISION_WRONGLY_ACCEPTED';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM <> 'Identificador ya usado para una transferencia distinta' THEN RAISE; END IF;
 END;
 IF (SELECT count(*) FROM jsonb_array_elements(public.mwd_history_receipts_v2_demo()) e(item)
 WHERE item->>'receipt_status'='merchant_verified') <> 1
 THEN RAISE EXCEPTION 'VERIFIED_RECEIPT_COUNT_INVALID'; END IF;
END $checks$;
RESET ROLE;
-- A NULL session authorization decision must fail closed, including reads and paid retries.
-- Override only inside the disposable rollback-only rehearsal, then restore the exact body.
SAVEPOINT null_session_check;
CREATE OR REPLACE FUNCTION mwd_pickup_private.has_live_reservation_session_v1()
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS 'SELECT NULL::boolean';
SET LOCAL ROLE authenticated;
DO $null_session$
BEGIN
 BEGIN
  PERFORM public.mwd_pay_merchant_demo('40000000-0000-4000-8000-000000000001');
  RAISE EXCEPTION 'NULL_SESSION_RETRY_ACCEPTED';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 BEGIN
  PERFORM public.mwd_history_receipts_v2_demo();
  RAISE EXCEPTION 'NULL_SESSION_HISTORY_ACCEPTED';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
END $null_session$;
RESET ROLE;
ROLLBACK TO SAVEPOINT null_session_check;
RELEASE SAVEPOINT null_session_check;
-- A revoked session must not be able to recover or settle a payment.
DELETE FROM auth.sessions WHERE id='10000000-0000-4000-8000-000000000001';
SET LOCAL ROLE authenticated;
DO $revoked$
BEGIN
 BEGIN
  PERFORM public.mwd_pay_merchant_demo('40000000-0000-4000-8000-000000000001');
  RAISE EXCEPTION 'REVOKED_RETRY_ACCEPTED';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 BEGIN
  PERFORM public.mwd_history_receipts_v2_demo();
  RAISE EXCEPTION 'REVOKED_HISTORY_ACCEPTED';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
END $revoked$;
RESET ROLE;
DO $invariants$
BEGIN
 IF (SELECT count(*) FROM mwd_finance_private.demo_merchant_settlements) <> 1
 OR (SELECT count(*) FROM public.mwd_operations) <> 3
 OR (SELECT balance_cents FROM public.mwd_wallets WHERE account_code='TEST-1') <> 8000
 OR (SELECT balance_cents FROM public.mwd_wallets WHERE account_code='TEST-2') <> 12000
 OR EXISTS(SELECT 1 FROM public.mwd_wallets WHERE reserved_cents<>0)
 OR (SELECT status FROM public.mwd_payment_requests WHERE id='40000000-0000-4000-8000-000000000002') <> 'pending'
 THEN RAISE EXCEPTION 'UNEXPECTED_FINANCIAL_STATE'; END IF;
END $invariants$;
ROLLBACK;
`);
