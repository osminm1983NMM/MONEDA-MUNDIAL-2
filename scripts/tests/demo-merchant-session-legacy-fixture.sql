\set ON_ERROR_STOP on
DO $$ BEGIN
 IF current_database()<>'mwd_merchant_session_fixture'
 OR (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database()) IS DISTINCT FROM 'MWD_DISPOSABLE_MERCHANT_SESSION_20261130'
 THEN RAISE EXCEPTION 'DISPOSABLE_DATABASE_REQUIRED'; END IF;
END $$;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;
CREATE SCHEMA auth;
CREATE SCHEMA mwd_finance_private;
CREATE SCHEMA mwd_pickup_private;
CREATE TABLE auth.users(id uuid PRIMARY KEY,is_anonymous boolean DEFAULT false,deleted_at timestamptz,banned_until timestamptz);
CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid REFERENCES auth.users,not_after timestamptz);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('fixture.user_id',true),'')::uuid $$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('fixture.jwt',true),'')::jsonb,'{}'::jsonb) $$;
GRANT USAGE ON SCHEMA auth TO authenticated;
CREATE TABLE public.mwd_wallets(user_id uuid PRIMARY KEY,account_code text UNIQUE NOT NULL,balance_cents bigint NOT NULL CHECK(balance_cents>=0));
CREATE TABLE public.mwd_operations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),actor_id uuid NOT NULL,request_id uuid NOT NULL,kind text NOT NULL,source_user_id uuid,destination_user_id uuid,amount_cents bigint,created_at timestamptz DEFAULT clock_timestamp(),UNIQUE(actor_id,request_id));
CREATE TABLE public.mwd_payment_requests(id uuid PRIMARY KEY,merchant_user_id uuid NOT NULL,amount_cents bigint NOT NULL,currency_code text NOT NULL DEFAULT 'MWD',status text NOT NULL DEFAULT 'pending');
CREATE TABLE mwd_finance_private.demo_fee_routes(real_payments_enabled boolean NOT NULL);
INSERT INTO mwd_finance_private.demo_fee_routes VALUES(false);
\ir ../proposals/demo-reservation-session-guard.sql
-- Transfer test double: atomic wallet deltas, actor/reference uniqueness, session guard.
-- Not the full real transfer implementation or a ledger certification.
CREATE FUNCTION public.mwd_transfer_demo(p_code text,p_amount bigint,p_request uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); d uuid; op uuid;
BEGIN
 IF NOT mwd_pickup_private.has_live_reservation_session_v1() THEN RAISE EXCEPTION 'session required' USING ERRCODE='42501'; END IF;
 SELECT user_id INTO STRICT d FROM public.mwd_wallets WHERE account_code=p_code;
 SELECT id INTO op FROM public.mwd_operations WHERE actor_id=u AND request_id=p_request;
 IF FOUND THEN RETURN jsonb_build_object('status','already_processed','operation_id',op); END IF;
 UPDATE public.mwd_wallets SET balance_cents=balance_cents-p_amount WHERE user_id=u;
 UPDATE public.mwd_wallets SET balance_cents=balance_cents+p_amount WHERE user_id=d;
 INSERT INTO public.mwd_operations(actor_id,request_id,kind,source_user_id,destination_user_id,amount_cents) VALUES(u,p_request,'transfer',u,d,p_amount) RETURNING id INTO op;
 RETURN jsonb_build_object('status','ok','operation_id',op);
END $$;
-- Baseline signatures/ACL for CREATE OR REPLACE.
CREATE FUNCTION public.mwd_pay_merchant_demo(p_payment_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'baseline placeholder'; END $$;
CREATE FUNCTION public.mwd_history_demo() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$ BEGIN RETURN '[]'::jsonb; END $$;
REVOKE ALL ON FUNCTION public.mwd_pay_merchant_demo(uuid),public.mwd_history_demo(),public.mwd_transfer_demo(text,bigint,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.mwd_pay_merchant_demo(uuid),public.mwd_history_demo(),public.mwd_transfer_demo(text,bigint,uuid) TO authenticated,service_role;
CREATE TEMP TABLE before_rpc AS SELECT oid,proacl,proowner,proconfig,prosecdef,provolatile FROM pg_proc WHERE oid IN(to_regprocedure('public.mwd_pay_merchant_demo(uuid)'),to_regprocedure('public.mwd_history_demo()'));
INSERT INTO auth.users(id) VALUES ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002'),('00000000-0000-4000-8000-000000000003');
INSERT INTO auth.sessions(id,user_id) SELECT ('10000000-0000-4000-8000-00000000000'||right(id::text,1))::uuid,id FROM auth.users;
INSERT INTO public.mwd_wallets SELECT id,'wallet-'||right(id::text,1),1000 FROM auth.users;
-- Three historical paid requests, including two coincident transfers for one.
INSERT INTO public.mwd_payment_requests(id,merchant_user_id,amount_cents,status)
SELECT ('20000000-0000-4000-8000-00000000000'||i)::uuid,'00000000-0000-4000-8000-000000000002',100,'paid' FROM generate_series(1,3) i;
INSERT INTO public.mwd_operations(actor_id,request_id,kind,source_user_id,destination_user_id,amount_cents)
SELECT a.id,p.id,'transfer',a.id,p.merchant_user_id,p.amount_cents FROM public.mwd_payment_requests p CROSS JOIN auth.users a
WHERE a.id='00000000-0000-4000-8000-000000000001' OR (a.id='00000000-0000-4000-8000-000000000003' AND p.id='20000000-0000-4000-8000-000000000001');
CREATE TEMP TABLE legacy_before AS SELECT * FROM public.mwd_operations;
BEGIN;
\ir ../proposals/demo-merchant-session-legacy-rehearsal.sql
COMMIT;
DO $$ BEGIN
 IF (SELECT count(*) FROM mwd_finance_private.demo_merchant_legacy_unverified)<>3 OR EXISTS(SELECT 1 FROM mwd_finance_private.demo_merchant_settlements) OR (SELECT count(*) FROM public.mwd_payment_requests WHERE status='paid')<>3 THEN RAISE EXCEPTION 'historical quarantine incorrect'; END IF;
 IF EXISTS(SELECT * FROM legacy_before EXCEPT SELECT * FROM public.mwd_operations) OR EXISTS(SELECT * FROM public.mwd_operations EXCEPT SELECT * FROM legacy_before) THEN RAISE EXCEPTION 'historical operations changed'; END IF;
 IF (SELECT count(*) FROM before_rpc b JOIN pg_proc p USING(oid) WHERE b.proacl IS NOT DISTINCT FROM p.proacl AND b.proowner=p.proowner AND b.proconfig IS NOT DISTINCT FROM p.proconfig AND b.prosecdef=p.prosecdef AND b.provolatile=p.provolatile)<>2 THEN RAISE EXCEPTION 'RPC metadata changed'; END IF;
 IF EXISTS(SELECT 1 FROM (VALUES('anon'),('authenticated'),('service_role')) r(role) CROSS JOIN (VALUES('mwd_finance_private.demo_merchant_settlements'),('mwd_finance_private.demo_merchant_legacy_unverified')) t(rel) WHERE has_table_privilege(r.role,t.rel,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')) THEN RAISE EXCEPTION 'private table exposed'; END IF;
END $$;
\echo PASS: three legacy payments quarantined without inferred settlement, original operations unchanged
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000001',false);
SELECT set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000001"}',false);
SET ROLE authenticated;
DO $$ BEGIN
 IF (SELECT count(*) FROM jsonb_array_elements(public.mwd_history_receipts_v2_demo()) e WHERE e->>'receipt_status'='legacy_unverified')<>3 THEN RAISE EXCEPTION 'legacy history classification'; END IF;
 BEGIN PERFORM public.mwd_pay_merchant_demo('20000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'legacy replay accepted'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Solicitud ya pagada' THEN RAISE; END IF; END;
END $$;
RESET ROLE;
INSERT INTO public.mwd_payment_requests(id,merchant_user_id,amount_cents) VALUES ('30000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002',100),('30000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002',100);
SET ROLE authenticated;
DO $$ DECLARE j jsonb; BEGIN
 j:=public.mwd_pay_merchant_demo('30000000-0000-4000-8000-000000000001');
 IF j->>'status' IS DISTINCT FROM 'ok' OR public.mwd_pay_merchant_demo('30000000-0000-4000-8000-000000000001')->>'status' IS DISTINCT FROM 'already_processed' THEN RAISE EXCEPTION 'new settlement retry'; END IF;
 IF (SELECT count(*) FROM jsonb_array_elements(public.mwd_history_receipts_v2_demo()) e WHERE e->>'receipt_status'='merchant_verified')<>1 THEN RAISE EXCEPTION 'new receipt missing'; END IF;
 PERFORM public.mwd_transfer_demo('wallet-2',100,'30000000-0000-4000-8000-000000000002');
 BEGIN PERFORM public.mwd_pay_merchant_demo('30000000-0000-4000-8000-000000000002'); RAISE EXCEPTION 'prior ordinary accepted'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Identificador ya usado para una transferencia distinta' THEN RAISE; END IF; END;
END $$;
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000003',false);
SELECT set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000003"}',false);
DO $$ BEGIN
 PERFORM public.mwd_transfer_demo('wallet-2',100,'30000000-0000-4000-8000-000000000001');
 BEGIN PERFORM public.mwd_pay_merchant_demo('30000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'foreign receipt accepted'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Solicitud ya pagada' THEN RAISE; END IF; END;
 IF (SELECT count(*) FROM jsonb_array_elements(public.mwd_history_receipts_v2_demo()) e WHERE e->>'receipt_status'='ordinary')<>1 OR EXISTS(SELECT 1 FROM jsonb_array_elements(public.mwd_history_receipts_v2_demo()) e WHERE e->>'receipt_status'='merchant_verified') THEN RAISE EXCEPTION 'foreign classification'; END IF;
END $$;
RESET ROLE;
\echo PASS: new payment bound once, unrelated transfer stays ordinary, historical receipt cannot be replayed
DELETE FROM auth.sessions WHERE id='10000000-0000-4000-8000-000000000001';
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000001',false);
SELECT set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000001"}',false);
SET ROLE authenticated;
DO $$ BEGIN
 BEGIN PERFORM public.mwd_pay_merchant_demo('30000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'revoked retry accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.mwd_history_demo(); RAISE EXCEPTION 'revoked history accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.mwd_history_receipts_v2_demo(); RAISE EXCEPTION 'revoked v2 accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000002',false);
SELECT set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000002"}',false);
DO $$ BEGIN
 IF (SELECT count(*) FROM jsonb_array_elements(public.mwd_history_receipts_v2_demo()) e WHERE e->>'receipt_status'='merchant_verified')<>1 OR (SELECT count(*) FROM jsonb_array_elements(public.mwd_history_receipts_v2_demo()) e WHERE e->>'receipt_status'='legacy_unverified')<>4 THEN RAISE EXCEPTION 'merchant history incomplete'; END IF;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF (SELECT count(*) FROM mwd_finance_private.demo_merchant_settlements)<>1 OR (SELECT count(*) FROM public.mwd_operations)<>7 OR (SELECT count(*) FROM public.mwd_payment_requests WHERE status='paid')<>4 OR (SELECT sum(balance_cents) FROM public.mwd_wallets)<>3000 OR (SELECT balance_cents FROM public.mwd_wallets WHERE account_code='wallet-1')<>800 OR (SELECT balance_cents FROM public.mwd_wallets WHERE account_code='wallet-2')<>1300 OR (SELECT balance_cents FROM public.mwd_wallets WHERE account_code='wallet-3')<>900 THEN RAISE EXCEPTION 'unexpected financial mutation'; END IF;
 IF has_function_privilege('anon','public.mwd_history_receipts_v2_demo()','EXECUTE') OR NOT has_function_privilege('authenticated','public.mwd_history_receipts_v2_demo()','EXECUTE') THEN RAISE EXCEPTION 'v2 ACL'; END IF;
END $$;
\echo PASS: revoked sessions rejected by payment and both histories, second account continues, exact wallet deltas conserved (test double)
