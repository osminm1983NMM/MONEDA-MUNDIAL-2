\set ON_ERROR_STOP on
DO $$ BEGIN
 IF current_database()<>'mwd_install_fixture' OR to_regclass('public.mwd_wallets') IS NOT NULL THEN RAISE EXCEPTION 'Unexpected database'; END IF;
END $$;
-- Reuses the roles created by the earlier fixture in the same ephemeral cluster.
CREATE SCHEMA auth;
CREATE SCHEMA mwd_pickup_private;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('fixture.user_id',true),'')::uuid $$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT '{}'::jsonb $$;
CREATE TABLE auth.users(id uuid PRIMARY KEY,is_anonymous boolean NOT NULL DEFAULT false,deleted_at timestamptz,banned_until timestamptz);
CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES auth.users(id),not_after timestamptz);
CREATE TABLE public.mwd_wallets(user_id uuid PRIMARY KEY,balance_cents bigint NOT NULL CHECK(balance_cents BETWEEN 0 AND 100000000000),account_code text UNIQUE NOT NULL);
ALTER TABLE public.mwd_wallets ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.mwd_operations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),actor_id uuid NOT NULL,request_id uuid NOT NULL,kind text NOT NULL,source_user_id uuid,destination_user_id uuid,amount_cents bigint NOT NULL,UNIQUE(actor_id,request_id));
INSERT INTO public.mwd_wallets VALUES ('00000000-0000-4000-8000-000000000001',10000,'TEST-1');
