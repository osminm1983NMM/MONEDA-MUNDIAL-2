\set ON_ERROR_STOP on
-- Synthetic, minimal integration fixture. No ledger or hosted Auth claims asserted.
DO $$ BEGIN
 IF current_database()<>'mwd_demo_isolated' OR shobj_description((SELECT oid FROM pg_database WHERE datname=current_database()),'pg_database') IS DISTINCT FROM 'MWD_DISPOSABLE_CONCURRENCY_TEST_ONLY' THEN RAISE EXCEPTION 'DISPOSABLE_DATABASE_REQUIRED'; END IF;
END $$;
CREATE SCHEMA mwd_finance_private;
CREATE TABLE mwd_finance_private.demo_fee_routes(real_payments_enabled boolean NOT NULL);
INSERT INTO mwd_finance_private.demo_fee_routes VALUES(false);
CREATE TABLE public.mwd_payment_requests(id uuid PRIMARY KEY,merchant_user_id uuid NOT NULL,amount_cents bigint NOT NULL,currency_code text NOT NULL DEFAULT 'MWD',status text NOT NULL DEFAULT 'pending');
ALTER TABLE public.mwd_operations ADD COLUMN created_at timestamptz NOT NULL DEFAULT clock_timestamp();
CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('fixture.jwt',true),''),'{}')::jsonb $$;
GRANT USAGE ON SCHEMA auth TO authenticated;
GRANT EXECUTE ON FUNCTION auth.uid(),auth.jwt() TO authenticated;
INSERT INTO auth.users(id) VALUES('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
INSERT INTO auth.sessions(id,user_id) VALUES('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001');
INSERT INTO public.mwd_wallets(user_id,balance_cents,account_code,reserved_cents) VALUES('00000000-0000-4000-8000-000000000002',10000,'TEST-2',0);
INSERT INTO public.mwd_payment_requests(id,merchant_user_id,amount_cents) VALUES('40000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002',1000),('40000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002',1000);
