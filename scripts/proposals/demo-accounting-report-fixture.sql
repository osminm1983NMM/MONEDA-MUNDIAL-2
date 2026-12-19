-- Synthetic schema for the accounting report only, not a replay of hosted DDL.
-- Run manually only after approval in a new disposable PostgreSQL 17 database.
-- No personal data, no RPC definitions and no real balances.
BEGIN;
DO $guard$
BEGIN
 IF current_database() <> 'mwd_accounting_report_fixture'
 OR current_setting('server_version_num')::int / 10000 <> 17
 OR (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database())
    IS DISTINCT FROM 'MWD_DISPOSABLE_ACCOUNTING_REPORT_20261218'
 OR inet_server_addr() IS NOT NULL
 OR EXISTS (SELECT 1 FROM pg_namespace WHERE nspname LIKE 'mwd_%')
 OR EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
            WHERE n.nspname='public' AND c.relname LIKE 'mwd_%')
 THEN RAISE EXCEPTION 'REFUSE_NONEMPTY_OR_NONLOCAL_FIXTURE'; END IF;
END $guard$;
CREATE SCHEMA mwd_finance_private;
CREATE SCHEMA mwd_swap_private;
CREATE SCHEMA mwd_pickup_private;
CREATE TABLE mwd_finance_private.demo_transfer_reconciliation_v1(structurally_valid boolean,difference_cents bigint);
CREATE TABLE mwd_finance_private.ledger_balance_check(total_debits bigint,total_credits bigint,entry_count integer);
CREATE TABLE mwd_finance_private.demo_ledger_alerts_v1(alert_status text);
CREATE TABLE mwd_finance_private.demo_wallet_opening_audit_v1(audit_status text,difference_from_default_cents bigint);
CREATE TABLE mwd_finance_private.demo_wallet_reconciliation_v1(reconciliation_status text);
CREATE TABLE public.mwd_wallets(balance_cents bigint,reserved_cents bigint);
CREATE TABLE public.mwd_operations(actor_id text,request_id text);
CREATE TABLE mwd_swap_private.demo_quotes(
 id integer,status text,user_id text,from_asset text,to_asset text,
 amount_in_micro bigint,amount_out_micro bigint,fee_out_micro bigint,
 gross_out_micro bigint,stable_per_coin numeric,executed_at timestamptz);
CREATE TABLE mwd_swap_private.demo_conversions(
 id integer,quote_id integer,user_id text,from_asset text,to_asset text,
 amount_in_micro bigint,amount_out_micro bigint,fee_out_micro bigint,
 stable_per_coin numeric,settled_at timestamptz);
CREATE TABLE mwd_swap_private.demo_journal(conversion_id integer,asset_code text,delta_micro bigint);
CREATE TABLE mwd_pickup_private.demo_mwd_reservation_reconciliation_v1(
 reconciliation_status text,overdue_count integer,reserved_cents bigint,
 journal_held_cents bigint,available_cents bigint,balance_cents bigint);
CREATE TABLE mwd_pickup_private.demo_mwd_reservations(
 user_id text,request_id text,status text,amount_cents bigint,
 created_at timestamptz,expires_at timestamptz,released_at timestamptz);
-- Baseline report intentionally contains independent synthetic rows.
INSERT INTO mwd_finance_private.demo_transfer_reconciliation_v1 VALUES(true,0);
INSERT INTO mwd_finance_private.ledger_balance_check VALUES(1000,1000,2);
INSERT INTO mwd_finance_private.demo_ledger_alerts_v1 VALUES('ok');
INSERT INTO mwd_finance_private.demo_wallet_opening_audit_v1 VALUES('matches_configured_default',0);
INSERT INTO mwd_finance_private.demo_wallet_reconciliation_v1 VALUES('opening_balance_independently_verified');
INSERT INTO public.mwd_wallets VALUES(100000,1000);
INSERT INTO public.mwd_operations VALUES('synthetic-A','request-A');
INSERT INTO mwd_swap_private.demo_quotes VALUES
 (1,'executed','synthetic-A','COIN','STABLE',1000000,1990000,10000,2000000,2,'2026-12-18T00:00:00Z');
INSERT INTO mwd_swap_private.demo_conversions VALUES
 (1,1,'synthetic-A','COIN','STABLE',1000000,1990000,10000,2,'2026-12-18T00:00:00Z');
INSERT INTO mwd_swap_private.demo_journal VALUES
 (1,'COIN',-1000000),(1,'COIN',1000000),(1,'STABLE',-1990000),(1,'STABLE',1990000);
INSERT INTO mwd_pickup_private.demo_mwd_reservation_reconciliation_v1 VALUES('OK',0,1000,1000,99000,100000);
INSERT INTO mwd_pickup_private.demo_mwd_reservations VALUES
 ('synthetic-A','reservation-A','held',1000,now()-interval '1 hour',now()+interval '23 hours',NULL);
COMMIT;
-- This schema deliberately omits production constraints to permit negative
-- report tests. Passing it never certifies hosted schema, RLS or atomicity.
