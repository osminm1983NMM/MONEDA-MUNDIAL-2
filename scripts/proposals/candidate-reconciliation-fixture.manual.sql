\set ON_ERROR_STOP on
-- SYNTHETIC query-validation fixture only; not a migration or a server emulator.
-- Requires a fresh disposable PostgreSQL 17 cluster via Unix socket.
-- Set the session marker explicitly before invocation. Never use a hosted database.
-- No RPC stubs: this fixture must NOT pass the full mobile/server preflight.
BEGIN;
SET LOCAL statement_timeout = '10s';
DO $$
BEGIN
 IF current_database() <> 'mwd_candidate_contract_fixture'
 OR current_setting('mwd.disposable_fixture',true) IS DISTINCT FROM 'candidate-contract-20261220'
 OR current_setting('server_version_num')::int/10000 <> 17
 OR inet_server_addr() IS NOT NULL
 THEN RAISE EXCEPTION 'DISPOSABLE_LOCAL_FIXTURE_REQUIRED'; END IF;
 IF to_regclass('public.mwd_wallets') IS NOT NULL
 OR to_regclass('public.mwd_operations') IS NOT NULL
 OR to_regnamespace('mwd_pickup_private') IS NOT NULL
 OR to_regnamespace('auth') IS NOT NULL
 THEN RAISE EXCEPTION 'FRESH_FIXTURE_REQUIRED'; END IF;
END $$;

CREATE SCHEMA mwd_pickup_private;
REVOKE ALL ON SCHEMA mwd_pickup_private FROM PUBLIC;
CREATE TABLE public.mwd_wallets (
 user_id uuid PRIMARY KEY,
 account_code text NOT NULL UNIQUE,
 balance_cents bigint NOT NULL CHECK(balance_cents BETWEEN 0 AND 100000000000),
 reserved_cents bigint NOT NULL CHECK(reserved_cents BETWEEN 0 AND balance_cents)
);
CREATE TABLE public.mwd_operations (
 id uuid PRIMARY KEY,
 actor_id uuid NOT NULL,
 request_id uuid NOT NULL,
 kind text NOT NULL,
 source_user_id uuid,
 destination_user_id uuid,
 amount_cents bigint NOT NULL CHECK(amount_cents > 0),
 created_at timestamptz NOT NULL,
 UNIQUE(actor_id,request_id)
);
CREATE TABLE mwd_pickup_private.demo_mwd_reservations (
 id uuid PRIMARY KEY,
 user_id uuid NOT NULL REFERENCES public.mwd_wallets(user_id) ON DELETE RESTRICT,
 request_id uuid NOT NULL,
 amount_cents bigint NOT NULL CHECK(amount_cents BETWEEN 100 AND 100000),
 currency_code text NOT NULL CHECK(currency_code='MWD'),
 status text NOT NULL CHECK(status IN ('held','cancelled','expired')),
 created_at timestamptz NOT NULL,
 expires_at timestamptz NOT NULL CHECK(expires_at>created_at),
 released_at timestamptz,
 UNIQUE(user_id,request_id),
 CHECK((status='held' AND released_at IS NULL) OR (status<>'held' AND released_at IS NOT NULL))
);
ALTER TABLE public.mwd_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mwd_operations ENABLE ROW LEVEL SECURITY;
ALTER TABLE mwd_pickup_private.demo_mwd_reservations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mwd_wallets,public.mwd_operations,mwd_pickup_private.demo_mwd_reservations FROM PUBLIC;

-- Illustrative transfer A -> B of 1,000 cents: opening totals 10,000 and 5,000.
-- Closing totals 9,000 and 6,000; A's hold 2,500; available A 6,500, B 6,000.
INSERT INTO public.mwd_wallets VALUES
 ('00000000-0000-4000-8000-000000000001','SYNTH-A',9000,2500),
 ('00000000-0000-4000-8000-000000000002','SYNTH-B',6000,0);
INSERT INTO public.mwd_operations VALUES
 ('00000000-0000-4000-8000-000000000101',
 '00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000201',
 'transfer','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002',
 1000,transaction_timestamp()-interval '1 hour');
INSERT INTO mwd_pickup_private.demo_mwd_reservations VALUES
 ('00000000-0000-4000-8000-000000000301','00000000-0000-4000-8000-000000000001',
 '00000000-0000-4000-8000-000000000401',2500,'MWD','held',
 transaction_timestamp()-interval '1 hour',transaction_timestamp()+interval '23 hours',NULL),
 ('00000000-0000-4000-8000-000000000302','00000000-0000-4000-8000-000000000001',
 '00000000-0000-4000-8000-000000000402',500,'MWD','cancelled',
 transaction_timestamp()-interval '3 hours',transaction_timestamp()+interval '21 hours',transaction_timestamp()-interval '2 hours'),
 ('00000000-0000-4000-8000-000000000303','00000000-0000-4000-8000-000000000002',
 '00000000-0000-4000-8000-000000000403',700,'MWD','expired',
 transaction_timestamp()-interval '26 hours',transaction_timestamp()-interval '2 hours',transaction_timestamp()-interval '1 hour');
COMMIT;
-- Run the read-only candidate-reservation-reconciliation.manual.sql separately,
-- only after explicit authorization. Expected: all twelve controls PASS.
-- This tests the query against illustrative rows, not transfer/reserve execution,
-- ledger conservation, RLS across accounts, commissions, or server behavior.
