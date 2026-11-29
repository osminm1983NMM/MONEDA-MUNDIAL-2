\set ON_ERROR_STOP on
-- Disposable fixture, after owner-session test. No hosted database.
DO $$ BEGIN
 IF current_database()<>'mwd_install_fixture' OR to_regnamespace('mwd_swap_private') IS NOT NULL THEN RAISE EXCEPTION 'Unexpected fixture'; END IF;
END $$;
ALTER TABLE public.mwd_payment_requests ADD COLUMN merchant_user_id uuid, ADD COLUMN currency_code text, ADD COLUMN amount_cents bigint;
CREATE SCHEMA mwd_swap_private;
CREATE TABLE mwd_swap_private.demo_rates(id text PRIMARY KEY,active boolean,stable_per_coin numeric,fee_bps integer);
CREATE TABLE mwd_swap_private.demo_quotes(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,client_request_id uuid,from_asset text,to_asset text,amount_in_micro bigint,gross_out_micro bigint,fee_out_micro bigint,amount_out_micro bigint,stable_per_coin numeric,expires_at timestamptz,status text DEFAULT 'pending',executed_at timestamptz,UNIQUE(user_id,client_request_id));
CREATE TABLE mwd_swap_private.demo_balances(user_id uuid,asset_code text,balance_micro bigint,updated_at timestamptz,PRIMARY KEY(user_id,asset_code));
CREATE TABLE mwd_swap_private.demo_pool(asset_code text PRIMARY KEY,balance_micro bigint);
CREATE TABLE mwd_swap_private.demo_conversions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),quote_id uuid UNIQUE,user_id uuid,from_asset text,to_asset text,amount_in_micro bigint,amount_out_micro bigint,fee_out_micro bigint,stable_per_coin numeric);
CREATE TABLE mwd_swap_private.demo_journal(conversion_id uuid,asset_code text,account_type text,delta_micro bigint);
CREATE FUNCTION mwd_swap_private.ensure_demo_balances(u uuid) RETURNS void LANGUAGE sql AS $$ INSERT INTO mwd_swap_private.demo_balances(user_id,asset_code,balance_micro) VALUES (u,'COIN',100000000),(u,'STABLE',100000000) ON CONFLICT DO NOTHING $$;
INSERT INTO mwd_swap_private.demo_rates VALUES ('sandbox_v1',true,0.125,25);
INSERT INTO mwd_swap_private.demo_pool VALUES ('COIN',1000000000),('STABLE',1000000000);
INSERT INTO public.mwd_payment_requests(id,status,merchant_user_id,currency_code,amount_cents) VALUES ('40000000-0000-4000-8000-000000000001','pending','00000000-0000-4000-8000-000000000002','MWD',1000);
INSERT INTO auth.sessions(id,user_id) VALUES ('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001');
\ir ../proposals/demo-financial-live-session-guard.sql
REVOKE ALL ON FUNCTION public.mwd_transfer_demo(text,bigint,uuid),public.mwd_contribute_demo(bigint,uuid),public.mwd_pay_merchant_demo(uuid),public.mwd_conversion_quote_demo(text,bigint,uuid),public.mwd_conversion_confirm_demo(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.mwd_transfer_demo(text,bigint,uuid),public.mwd_contribute_demo(bigint,uuid),public.mwd_pay_merchant_demo(uuid),public.mwd_conversion_quote_demo(text,bigint,uuid),public.mwd_conversion_confirm_demo(uuid) TO authenticated;
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000001',false);
SELECT set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000001"}',false);
SET ROLE authenticated;
DO $$ DECLARE q uuid; BEGIN
 IF public.mwd_transfer_demo('TEST-2',1000,'50000000-0000-4000-8000-000000000001')->>'status'<>'ok' THEN RAISE EXCEPTION 'Transfer failed'; END IF;
 IF public.mwd_contribute_demo(1000,'50000000-0000-4000-8000-000000000002')->>'status'<>'ok' THEN RAISE EXCEPTION 'Contribution failed'; END IF;
 IF public.mwd_pay_merchant_demo('40000000-0000-4000-8000-000000000001')->>'status'<>'ok' THEN RAISE EXCEPTION 'Merchant failed'; END IF;
 q:=(public.mwd_conversion_quote_demo('STABLE',1000000,'50000000-0000-4000-8000-000000000003')->>'quoteId')::uuid;
 IF public.mwd_conversion_confirm_demo(q)->>'status'<>'ok' THEN RAISE EXCEPTION 'Conversion failed'; END IF;
 IF public.mwd_conversion_confirm_demo(q)->>'status'<>'already_processed' THEN RAISE EXCEPTION 'Conversion replay failed'; END IF;
 PERFORM set_config('fixture.quote_id',q::text,false);
END $$;
RESET ROLE;
DELETE FROM auth.sessions WHERE id='10000000-0000-4000-8000-000000000001';
SET ROLE authenticated;
DO $$ BEGIN
 BEGIN PERFORM public.mwd_transfer_demo('TEST-2',1000,'50000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'Revoked transfer replay accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.mwd_contribute_demo(1000,'50000000-0000-4000-8000-000000000002'); RAISE EXCEPTION 'Revoked contribution replay accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.mwd_pay_merchant_demo('40000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'Revoked payment replay accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.mwd_conversion_quote_demo('STABLE',1000000,gen_random_uuid()); RAISE EXCEPTION 'Revoked quote accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.mwd_conversion_confirm_demo(current_setting('fixture.quote_id')::uuid); RAISE EXCEPTION 'Revoked conversion replay accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF (SELECT balance_cents FROM public.mwd_wallets WHERE account_code='TEST-1')<>7000 OR (SELECT balance_cents FROM public.mwd_wallets WHERE account_code='TEST-2')<>12000
 OR (SELECT count(*) FROM public.mwd_operations)<>3 OR (SELECT count(*) FROM mwd_swap_private.demo_conversions)<>1 OR (SELECT count(*) FROM mwd_swap_private.demo_quotes)<>1 OR (SELECT count(*) FROM mwd_swap_private.demo_journal)<>4
 OR EXISTS(SELECT asset_code FROM mwd_swap_private.demo_journal GROUP BY asset_code HAVING sum(delta_micro)<>0)
 THEN RAISE EXCEPTION 'Unexpected final financial state'; END IF;
END $$;
