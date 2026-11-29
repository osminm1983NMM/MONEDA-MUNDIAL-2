\set ON_ERROR_STOP on
-- Disposable local fixture only, after installation and rollback rehearsals.
DO $$ BEGIN
 IF current_database()<>'mwd_install_fixture' OR to_regclass('public.mwd_admin_roles') IS NOT NULL THEN RAISE EXCEPTION 'Unexpected fixture'; END IF;
END $$;
CREATE SCHEMA mwd_partners_private;
CREATE SCHEMA mwd_remittance_demo_private;
CREATE SCHEMA mwd_finance_private;
CREATE TABLE public.mwd_admin_roles(user_id uuid PRIMARY KEY,role text NOT NULL);
CREATE TABLE public.mwd_merchants(id uuid PRIMARY KEY);
CREATE TABLE public.mwd_payment_requests(id uuid PRIMARY KEY,status text);
CREATE TABLE mwd_finance_private.demo_fee_routes(origin_country text,destination_country text,country_name text,payout_currency text,fee_bps integer,min_fee_cents bigint,provider_cost_cents bigint,card_extra_cost_cents bigint,simulator_enabled boolean,real_payments_enabled boolean,updated_at timestamptz,PRIMARY KEY(origin_country,destination_country));
CREATE TABLE mwd_finance_private.demo_fee_change_audit(actor_id uuid,origin_country text,destination_country text,old_fee_bps integer,new_fee_bps integer,old_min_fee_cents bigint,new_min_fee_cents bigint);
INSERT INTO public.mwd_admin_roles VALUES ('00000000-0000-4000-8000-000000000001','owner');
INSERT INTO mwd_finance_private.demo_fee_routes VALUES ('US','HN','Honduras','HNL',100,100,0,0,true,false,now());
\ir ../proposals/demo-owner-live-session-guard.sql
REVOKE ALL ON FUNCTION mwd_partners_private.assert_owner(),mwd_remittance_demo_private.assert_owner() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.mwd_owner_summary_demo(),public.mwd_owner_demo_fee_catalog(),public.mwd_owner_update_demo_fee(text,integer,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.mwd_owner_summary_demo(),public.mwd_owner_demo_fee_catalog(),public.mwd_owner_update_demo_fee(text,integer,bigint) TO authenticated;
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000001',false);
SELECT set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000001"}',false);
DO $$ BEGIN
 IF mwd_partners_private.assert_owner() IS DISTINCT FROM auth.uid() OR mwd_remittance_demo_private.assert_owner() IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Valid owner rejected'; END IF;
END $$;
SET ROLE authenticated;
DO $$ BEGIN
 IF public.mwd_owner_summary_demo()->>'cuentas' IS DISTINCT FROM '2' THEN RAISE EXCEPTION 'Owner summary failed'; END IF;
 IF jsonb_array_length(public.mwd_owner_demo_fee_catalog())<>1 THEN RAISE EXCEPTION 'Fee catalog failed'; END IF;
 IF public.mwd_owner_update_demo_fee('HN',100,100)->>'status' IS DISTINCT FROM 'unchanged_simulation' THEN RAISE EXCEPTION 'Valid fee request failed'; END IF;
END $$;
RESET ROLE;
-- Owner role remains assigned, but the session is revoked.
DELETE FROM auth.sessions WHERE id='10000000-0000-4000-8000-000000000001';
DO $$ BEGIN
 BEGIN PERFORM mwd_partners_private.assert_owner(); RAISE EXCEPTION 'Revoked owner accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM mwd_remittance_demo_private.assert_owner(); RAISE EXCEPTION 'Revoked owner accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SET ROLE authenticated;
DO $$ BEGIN
 BEGIN PERFORM public.mwd_owner_summary_demo(); RAISE EXCEPTION 'Revoked summary accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.mwd_owner_demo_fee_catalog(); RAISE EXCEPTION 'Revoked catalog accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.mwd_owner_update_demo_fee('HN',200,100); RAISE EXCEPTION 'Revoked fee update accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF (SELECT fee_bps FROM mwd_finance_private.demo_fee_routes WHERE destination_country='HN')<>100 OR EXISTS(SELECT 1 FROM mwd_finance_private.demo_fee_change_audit) THEN RAISE EXCEPTION 'Fee altered by revoked owner'; END IF;
END $$;
