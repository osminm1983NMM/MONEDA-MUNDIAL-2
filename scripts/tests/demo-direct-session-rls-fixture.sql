\set ON_ERROR_STOP on
DO $$ BEGIN IF current_database()<>'mwd_direct_session_fixture' THEN RAISE EXCEPTION 'wrong fixture'; END IF; END $$;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE SCHEMA auth;
CREATE SCHEMA mwd_pickup_private;
REVOKE ALL ON SCHEMA mwd_pickup_private FROM PUBLIC,anon,authenticated;
CREATE TABLE auth.users(id uuid PRIMARY KEY,is_anonymous boolean NOT NULL DEFAULT false,deleted_at timestamptz,banned_until timestamptz);
CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid REFERENCES auth.users(id),not_after timestamptz);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('fixture.user_id',true),'')::uuid $$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('fixture.jwt',true),'')::jsonb,'{}'::jsonb) $$;
GRANT USAGE ON SCHEMA auth TO authenticated;
\ir ../proposals/demo-reservation-session-guard.sql
CREATE TABLE public.mwd_wallets(user_id uuid PRIMARY KEY,balance_cents bigint);
CREATE TABLE public.mwd_operations(id integer PRIMARY KEY,source_user_id uuid,destination_user_id uuid,amount_cents bigint);
CREATE TABLE public.mwd_admin_roles(user_id uuid PRIMARY KEY,role text);
CREATE TABLE public.mwd_merchants(owner_user_id uuid,business_name text,country_code text DEFAULT 'US',created_at timestamptz DEFAULT now());
CREATE TABLE public.mwd_payment_requests(id integer PRIMARY KEY,merchant_user_id uuid,status text);
ALTER TABLE public.mwd_wallets ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.mwd_wallets TO authenticated;
ALTER TABLE public.mwd_operations ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.mwd_operations TO authenticated;
ALTER TABLE public.mwd_admin_roles ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.mwd_admin_roles TO authenticated;
ALTER TABLE public.mwd_merchants ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.mwd_merchants TO authenticated;
ALTER TABLE public.mwd_payment_requests ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.mwd_payment_requests TO authenticated;
GRANT INSERT ON public.mwd_merchants,public.mwd_payment_requests TO authenticated;
GRANT UPDATE(business_name,country_code) ON public.mwd_merchants TO authenticated;
CREATE POLICY mwd_wallets_read_own ON public.mwd_wallets FOR SELECT TO authenticated USING ((SELECT auth.uid())=user_id);
CREATE POLICY mwd_operations_read_participant ON public.mwd_operations FOR SELECT TO authenticated USING ((SELECT auth.uid())=source_user_id OR (SELECT auth.uid())=destination_user_id);
CREATE POLICY mwd_admin_roles_read_own ON public.mwd_admin_roles FOR SELECT TO authenticated USING ((SELECT auth.uid())=user_id);
CREATE POLICY mwd_merchants_select_own ON public.mwd_merchants FOR SELECT TO authenticated USING ((SELECT auth.uid())=owner_user_id);
CREATE POLICY mwd_merchants_insert_own ON public.mwd_merchants FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid())=owner_user_id);
CREATE POLICY mwd_merchants_update_own ON public.mwd_merchants FOR UPDATE TO authenticated USING ((SELECT auth.uid())=owner_user_id) WITH CHECK ((SELECT auth.uid())=owner_user_id);
CREATE POLICY mwd_payment_requests_select_merchant ON public.mwd_payment_requests FOR SELECT TO authenticated USING ((SELECT auth.uid())=merchant_user_id);
CREATE POLICY mwd_payment_requests_insert_merchant ON public.mwd_payment_requests FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid())=merchant_user_id AND status='pending');
INSERT INTO auth.users(id) VALUES ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002'),('00000000-0000-4000-8000-000000000003');
INSERT INTO auth.sessions VALUES ('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001',NULL),('10000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002',NULL);
INSERT INTO public.mwd_wallets VALUES ('00000000-0000-4000-8000-000000000001',1000),('00000000-0000-4000-8000-000000000002',2000),('00000000-0000-4000-8000-000000000003',3000);
INSERT INTO public.mwd_operations VALUES (1,'00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002',100),(2,'00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003',200);
INSERT INTO public.mwd_admin_roles VALUES ('00000000-0000-4000-8000-000000000001','owner'),('00000000-0000-4000-8000-000000000002','agent');
INSERT INTO public.mwd_merchants(owner_user_id,business_name) VALUES ('00000000-0000-4000-8000-000000000001','fixture A'),('00000000-0000-4000-8000-000000000002','fixture B');
INSERT INTO public.mwd_payment_requests VALUES (1,'00000000-0000-4000-8000-000000000001','pending'),(2,'00000000-0000-4000-8000-000000000002','paid');
CREATE TEMP TABLE original_policies AS SELECT * FROM pg_policies WHERE schemaname='public';
CREATE TEMP TABLE original_acl AS SELECT oid,relacl FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind='r';
CREATE TEMP TABLE original_column_acl AS SELECT a.attrelid,a.attnum,a.attacl FROM pg_attribute a JOIN original_acl c ON c.oid=a.attrelid WHERE a.attnum>0 AND NOT a.attisdropped;
SET ROLE authenticated;
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000001',false),set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000001"}',false);
DO $$ BEGIN IF (SELECT count(*) FROM public.mwd_wallets)<>1 THEN RAISE EXCEPTION 'Baseline invalid'; END IF; END $$;
RESET ROLE;
DELETE FROM auth.sessions WHERE id='10000000-0000-4000-8000-000000000001';
SET ROLE authenticated;
DO $$ BEGIN IF (SELECT count(*) FROM public.mwd_wallets)<>1 THEN RAISE EXCEPTION 'Expected baseline stale JWT exposure not reproduced'; END IF; END $$;
RESET ROLE;
\echo PASS original ownership policy permits own wallet with deleted synthetic session
SELECT set_config('mwd.disposable_fixture','direct-session-20261203',false);
\ir ../proposals/demo-direct-session-rls-rehearsal.sql
DO $$ BEGIN IF has_schema_privilege('authenticated','mwd_pickup_private','USAGE') OR has_function_privilege('anon','mwd_pickup_private.direct_live_session_v1()','EXECUTE') OR has_function_privilege('authenticated','mwd_pickup_private.has_live_reservation_session_v1()','EXECUTE') THEN RAISE EXCEPTION 'Unexpected client privilege'; END IF; END $$;
SET ROLE authenticated;
DO $$ BEGIN
 IF (SELECT count(*) FROM public.mwd_wallets)+(SELECT count(*) FROM public.mwd_operations)+(SELECT count(*) FROM public.mwd_admin_roles)+(SELECT count(*) FROM public.mwd_merchants)+(SELECT count(*) FROM public.mwd_payment_requests)<>0 THEN RAISE EXCEPTION 'Revoked or invalid session read allowed'; END IF;
 UPDATE public.mwd_merchants SET business_name='blocked update'; IF FOUND THEN RAISE EXCEPTION 'Merchant update allowed'; END IF;
 BEGIN INSERT INTO public.mwd_merchants(owner_user_id,business_name) VALUES ('00000000-0000-4000-8000-000000000001','blocked'); RAISE EXCEPTION 'Merchant write allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN INSERT INTO public.mwd_payment_requests VALUES (999,'00000000-0000-4000-8000-000000000001','pending'); RAISE EXCEPTION 'Payment request write allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
\echo PASS revoked session denied all five reads, two inserts and merchant update
INSERT INTO auth.sessions VALUES ('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001',NULL);
SET ROLE authenticated;
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000001',false),set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000001"}',false);
DO $$ BEGIN
 IF (SELECT count(*) FROM public.mwd_wallets)<>1 OR (SELECT balance_cents FROM public.mwd_wallets)<>1000 OR (SELECT count(*) FROM public.mwd_operations)<>1 OR (SELECT count(*) FROM public.mwd_admin_roles)<>1 OR (SELECT count(*) FROM public.mwd_merchants)<>1 OR (SELECT count(*) FROM public.mwd_payment_requests)<>1 THEN RAISE EXCEPTION 'Valid session or ownership regression'; END IF;
 UPDATE public.mwd_merchants SET business_name='updated A',country_code='HN' WHERE owner_user_id='00000000-0000-4000-8000-000000000001'; IF NOT FOUND THEN RAISE EXCEPTION 'Authorized merchant update denied'; END IF;
 UPDATE public.mwd_merchants SET business_name='cross owner' WHERE owner_user_id='00000000-0000-4000-8000-000000000002'; IF FOUND THEN RAISE EXCEPTION 'Cross-owner merchant update allowed'; END IF;
 BEGIN UPDATE public.mwd_merchants SET owner_user_id='00000000-0000-4000-8000-000000000002'; RAISE EXCEPTION 'Ownership update allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN UPDATE public.mwd_merchants SET created_at=clock_timestamp(); RAISE EXCEPTION 'Timestamp update allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 INSERT INTO public.mwd_merchants(owner_user_id,business_name) VALUES ('00000000-0000-4000-8000-000000000001','new valid merchant');
 INSERT INTO public.mwd_payment_requests VALUES (3,'00000000-0000-4000-8000-000000000001','pending');
 BEGIN INSERT INTO public.mwd_payment_requests VALUES (4,'00000000-0000-4000-8000-000000000002','pending'); RAISE EXCEPTION 'Cross-owner insertion accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN INSERT INTO public.mwd_payment_requests VALUES (5,'00000000-0000-4000-8000-000000000001','paid'); RAISE EXCEPTION 'Paid insertion accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN UPDATE public.mwd_wallets SET balance_cents=0; RAISE EXCEPTION 'Wallet update accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM mwd_pickup_private.direct_live_session_v1(); RAISE EXCEPTION 'Direct helper execution accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000002',false),set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000002"}',false);
DO $$ BEGIN IF (SELECT balance_cents FROM public.mwd_wallets)<>2000 OR (SELECT count(*) FROM public.mwd_operations)<>2 OR (SELECT count(*) FROM public.mwd_payment_requests)<>1 THEN RAISE EXCEPTION 'Account B ownership regression'; END IF; END $$;
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000001',false),set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000002"}',false);
DO $$ BEGIN
 IF (SELECT count(*) FROM public.mwd_wallets)+(SELECT count(*) FROM public.mwd_operations)+(SELECT count(*) FROM public.mwd_admin_roles)+(SELECT count(*) FROM public.mwd_merchants)+(SELECT count(*) FROM public.mwd_payment_requests)<>0 THEN RAISE EXCEPTION 'Revoked or invalid session read allowed'; END IF;
 UPDATE public.mwd_merchants SET business_name='blocked update'; IF FOUND THEN RAISE EXCEPTION 'Merchant update allowed'; END IF;
 BEGIN INSERT INTO public.mwd_merchants(owner_user_id,business_name) VALUES ('00000000-0000-4000-8000-000000000001','blocked'); RAISE EXCEPTION 'Merchant write allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN INSERT INTO public.mwd_payment_requests VALUES (999,'00000000-0000-4000-8000-000000000001','pending'); RAISE EXCEPTION 'Payment request write allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000001',false),set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"malformed"}',false);
DO $$ BEGIN
 IF (SELECT count(*) FROM public.mwd_wallets)+(SELECT count(*) FROM public.mwd_operations)+(SELECT count(*) FROM public.mwd_admin_roles)+(SELECT count(*) FROM public.mwd_merchants)+(SELECT count(*) FROM public.mwd_payment_requests)<>0 THEN RAISE EXCEPTION 'Revoked or invalid session read allowed'; END IF;
 UPDATE public.mwd_merchants SET business_name='blocked update'; IF FOUND THEN RAISE EXCEPTION 'Merchant update allowed'; END IF;
 BEGIN INSERT INTO public.mwd_merchants(owner_user_id,business_name) VALUES ('00000000-0000-4000-8000-000000000001','blocked'); RAISE EXCEPTION 'Merchant write allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN INSERT INTO public.mwd_payment_requests VALUES (999,'00000000-0000-4000-8000-000000000001','pending'); RAISE EXCEPTION 'Payment request write allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000001',false),set_config('fixture.jwt','{"role":"authenticated","is_anonymous":true,"session_id":"10000000-0000-4000-8000-000000000001"}',false);
DO $$ BEGIN
 IF (SELECT count(*) FROM public.mwd_wallets)+(SELECT count(*) FROM public.mwd_operations)+(SELECT count(*) FROM public.mwd_admin_roles)+(SELECT count(*) FROM public.mwd_merchants)+(SELECT count(*) FROM public.mwd_payment_requests)<>0 THEN RAISE EXCEPTION 'Revoked or invalid session read allowed'; END IF;
 UPDATE public.mwd_merchants SET business_name='blocked update'; IF FOUND THEN RAISE EXCEPTION 'Merchant update allowed'; END IF;
 BEGIN INSERT INTO public.mwd_merchants(owner_user_id,business_name) VALUES ('00000000-0000-4000-8000-000000000001','blocked'); RAISE EXCEPTION 'Merchant write allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN INSERT INTO public.mwd_payment_requests VALUES (999,'00000000-0000-4000-8000-000000000001','pending'); RAISE EXCEPTION 'Payment request write allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
\echo PASS active sessions, ownership, malformed and mismatched session, anonymous claim
UPDATE auth.sessions SET not_after=clock_timestamp()-interval '1 second' WHERE id='10000000-0000-4000-8000-000000000001';
SET ROLE authenticated;
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000001',false),set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000001"}',false);
DO $$ BEGIN
 IF (SELECT count(*) FROM public.mwd_wallets)+(SELECT count(*) FROM public.mwd_operations)+(SELECT count(*) FROM public.mwd_admin_roles)+(SELECT count(*) FROM public.mwd_merchants)+(SELECT count(*) FROM public.mwd_payment_requests)<>0 THEN RAISE EXCEPTION 'Revoked or invalid session read allowed'; END IF;
 UPDATE public.mwd_merchants SET business_name='blocked update'; IF FOUND THEN RAISE EXCEPTION 'Merchant update allowed'; END IF;
 BEGIN INSERT INTO public.mwd_merchants(owner_user_id,business_name) VALUES ('00000000-0000-4000-8000-000000000001','blocked'); RAISE EXCEPTION 'Merchant write allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN INSERT INTO public.mwd_payment_requests VALUES (999,'00000000-0000-4000-8000-000000000001','pending'); RAISE EXCEPTION 'Payment request write allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
UPDATE auth.sessions SET not_after=NULL WHERE id='10000000-0000-4000-8000-000000000001';
UPDATE auth.users SET banned_until=clock_timestamp()+interval '1 hour' WHERE id='00000000-0000-4000-8000-000000000001';
SET ROLE authenticated;
DO $$ BEGIN
 IF (SELECT count(*) FROM public.mwd_wallets)+(SELECT count(*) FROM public.mwd_operations)+(SELECT count(*) FROM public.mwd_admin_roles)+(SELECT count(*) FROM public.mwd_merchants)+(SELECT count(*) FROM public.mwd_payment_requests)<>0 THEN RAISE EXCEPTION 'Revoked or invalid session read allowed'; END IF;
 UPDATE public.mwd_merchants SET business_name='blocked update'; IF FOUND THEN RAISE EXCEPTION 'Merchant update allowed'; END IF;
 BEGIN INSERT INTO public.mwd_merchants(owner_user_id,business_name) VALUES ('00000000-0000-4000-8000-000000000001','blocked'); RAISE EXCEPTION 'Merchant write allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN INSERT INTO public.mwd_payment_requests VALUES (999,'00000000-0000-4000-8000-000000000001','pending'); RAISE EXCEPTION 'Payment request write allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
UPDATE auth.users SET banned_until=NULL,deleted_at=clock_timestamp() WHERE id='00000000-0000-4000-8000-000000000001';
SET ROLE authenticated;
DO $$ BEGIN
 IF (SELECT count(*) FROM public.mwd_wallets)+(SELECT count(*) FROM public.mwd_operations)+(SELECT count(*) FROM public.mwd_admin_roles)+(SELECT count(*) FROM public.mwd_merchants)+(SELECT count(*) FROM public.mwd_payment_requests)<>0 THEN RAISE EXCEPTION 'Revoked or invalid session read allowed'; END IF;
 UPDATE public.mwd_merchants SET business_name='blocked update'; IF FOUND THEN RAISE EXCEPTION 'Merchant update allowed'; END IF;
 BEGIN INSERT INTO public.mwd_merchants(owner_user_id,business_name) VALUES ('00000000-0000-4000-8000-000000000001','blocked'); RAISE EXCEPTION 'Merchant write allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN INSERT INTO public.mwd_payment_requests VALUES (999,'00000000-0000-4000-8000-000000000001','pending'); RAISE EXCEPTION 'Payment request write allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
UPDATE auth.users SET deleted_at=NULL WHERE id='00000000-0000-4000-8000-000000000001';
\echo PASS expired session, banned and deleted account denied
DO $$ BEGIN IF (SELECT count(*) FROM public.mwd_payment_requests)<>3 OR (SELECT count(*) FROM public.mwd_merchants)<>3 OR (SELECT sum(balance_cents) FROM public.mwd_wallets)<>6000 THEN RAISE EXCEPTION 'Unexpected fixture data mutation'; END IF; END $$;
\ir ../proposals/demo-direct-session-rls-rollback-rehearsal.sql
DO $$ BEGIN
 IF EXISTS((SELECT * FROM original_policies EXCEPT SELECT * FROM pg_policies WHERE schemaname='public') UNION ALL (SELECT * FROM pg_policies WHERE schemaname='public' EXCEPT SELECT * FROM original_policies))
 OR EXISTS(SELECT 1 FROM original_acl a JOIN pg_class c USING(oid) WHERE a.relacl IS DISTINCT FROM c.relacl)
 OR EXISTS(SELECT 1 FROM original_column_acl a JOIN pg_attribute b USING(attrelid,attnum) WHERE a.attacl IS DISTINCT FROM b.attacl)
 OR to_regprocedure('mwd_pickup_private.direct_live_session_v1()') IS NOT NULL THEN RAISE EXCEPTION 'Rollback did not preserve original policy and ACL'; END IF;
END $$;
\echo PASS rollback preserves original eight policies and table and column grants
