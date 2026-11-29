\set ON_ERROR_STOP on
-- Run ONLY in a disposable, empty PostgreSQL 17 database as its owner.
-- This fixture deliberately models the relevant schema, not Supabase Auth or full production behavior.
DO $$
BEGIN
 IF to_regclass('public.mwd_wallets') IS NOT NULL OR
    to_regnamespace('mwd_finance_private') IS NOT NULL THEN
  RAISE EXCEPTION 'Refusing to run against existing Moneda Mundial database';
 END IF;
END $$;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE SCHEMA mwd_finance_private;
CREATE SCHEMA mwd_pickup_private;
CREATE TABLE mwd_pickup_private.demo_orders(id uuid PRIMARY KEY);
CREATE TABLE public.mwd_wallets(user_id uuid PRIMARY KEY, balance_cents bigint NOT NULL DEFAULT 1000000);
ALTER TABLE public.mwd_wallets ENABLE ROW LEVEL SECURITY;
CREATE TABLE mwd_finance_private.ledger_accounts(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), account_code text UNIQUE NOT NULL,
 owner_user_id uuid, currency_code text NOT NULL CHECK(currency_code ~ '^[A-Z]{3}$'),
 account_type text NOT NULL CHECK(account_type IN ('customer_liability','provider_clearing','fee_revenue','suspense')));
CREATE TABLE mwd_finance_private.ledger_transactions(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),external_reference text UNIQUE,
 transaction_kind text NOT NULL, currency_code text NOT NULL CHECK(currency_code ~ '^[A-Z]{3}$'),
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','posted','void')),
 CONSTRAINT ledger_transactions_transaction_kind_check CHECK(transaction_kind IN ('deposit','withdrawal','wallet_transfer','direct_transfer','fee','reversal','demo_contribution')));
CREATE TABLE mwd_finance_private.ledger_entries(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 transaction_id uuid NOT NULL REFERENCES mwd_finance_private.ledger_transactions(id),
 account_id uuid NOT NULL REFERENCES mwd_finance_private.ledger_accounts(id),
 entry_side text NOT NULL CHECK(entry_side IN ('debit','credit')),
 amount_minor bigint NOT NULL CHECK(amount_minor>0));
ALTER TABLE mwd_finance_private.ledger_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE mwd_finance_private.ledger_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE mwd_finance_private.ledger_entries ENABLE ROW LEVEL SECURITY;
-- A representative posting guard; hosted triggers need separate integration testing.
CREATE FUNCTION mwd_finance_private.fixture_check_posted() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status='posted' AND (SELECT count(*)<2 OR coalesce(sum(CASE WHEN entry_side='debit' THEN amount_minor ELSE -amount_minor END),0)<>0
 FROM mwd_finance_private.ledger_entries WHERE transaction_id=NEW.id) THEN
  RAISE EXCEPTION 'Unbalanced journal';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER fixture_check_posted BEFORE UPDATE OF status ON mwd_finance_private.ledger_transactions
 FOR EACH ROW EXECUTE FUNCTION mwd_finance_private.fixture_check_posted();
INSERT INTO public.mwd_wallets(user_id,balance_cents) VALUES ('00000000-0000-4000-8000-000000000001',991100);
\ir ../proposals/demo-wallet-opening-ledger.sql
DO $$
DECLARE u uuid:='00000000-0000-4000-8000-000000000002'; bad uuid:='00000000-0000-4000-8000-000000000003'; collision uuid:='00000000-0000-4000-8000-000000000004'; t uuid;
BEGIN
 IF (SELECT balance_cents FROM public.mwd_wallets WHERE user_id='00000000-0000-4000-8000-000000000001') IS DISTINCT FROM 991100::bigint OR EXISTS(SELECT 1 FROM mwd_finance_private.ledger_transactions) THEN
  RAISE EXCEPTION 'Legacy wallet altered';
 END IF;
 INSERT INTO public.mwd_wallets(user_id) VALUES(u);
 SELECT id INTO STRICT t FROM mwd_finance_private.ledger_transactions WHERE external_reference='mwd-demo-opening:'||u::text AND transaction_kind='demo_opening' AND currency_code='MWD' AND status='posted';
 IF (SELECT balance_cents FROM public.mwd_wallets WHERE user_id=u) IS DISTINCT FROM 1000000::bigint OR
 (SELECT count(*) FROM mwd_finance_private.ledger_entries WHERE transaction_id=t)<>2 OR
 NOT EXISTS(SELECT 1 FROM mwd_finance_private.ledger_entries e JOIN mwd_finance_private.ledger_accounts a ON a.id=e.account_id WHERE e.transaction_id=t AND e.entry_side='credit' AND e.amount_minor=1000000 AND a.owner_user_id=u AND a.account_type='customer_liability' AND a.currency_code='MWD') OR
 NOT EXISTS(SELECT 1 FROM mwd_finance_private.ledger_entries e JOIN mwd_finance_private.ledger_accounts a ON a.id=e.account_id WHERE e.transaction_id=t AND e.entry_side='debit' AND e.amount_minor=1000000 AND a.account_code='MWD-DEMO-ISSUANCE-OPENING' AND a.owner_user_id IS NULL AND a.currency_code='MWD') THEN
 RAISE EXCEPTION 'Opening journal invalid';
 END IF;
 BEGIN
 INSERT INTO public.mwd_wallets(user_id) VALUES(u);
 RAISE EXCEPTION 'Duplicate unexpectedly succeeded';
 EXCEPTION WHEN unique_violation THEN NULL;
 END;
 BEGIN
 INSERT INTO public.mwd_wallets(user_id,balance_cents) VALUES(bad,999999);
 RAISE EXCEPTION 'Incorrect opening unexpectedly succeeded';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
 INSERT INTO mwd_finance_private.ledger_accounts(account_code,owner_user_id,currency_code,account_type)
 VALUES('MWD-DEMO-USER-'||collision::text,NULL,'MWD','suspense');
 BEGIN
 INSERT INTO public.mwd_wallets(user_id) VALUES(collision);
 RAISE EXCEPTION 'Account collision unexpectedly succeeded';
 EXCEPTION WHEN no_data_found THEN NULL;
 END;
 IF EXISTS(SELECT 1 FROM public.mwd_wallets WHERE user_id IN (bad,collision)) OR (SELECT count(*) FROM mwd_finance_private.ledger_transactions)<>1 OR (SELECT count(*) FROM mwd_finance_private.ledger_entries)<>2 THEN
 RAISE EXCEPTION 'Failed operations left partial state';
 END IF;
 IF has_function_privilege('anon','mwd_finance_private.post_demo_wallet_opening_v1()','EXECUTE') OR has_function_privilege('authenticated','mwd_finance_private.post_demo_wallet_opening_v1()','EXECUTE') THEN
 RAISE EXCEPTION 'Unexpected trigger function permission';
 END IF;
 RAISE NOTICE 'PASS: legacy preserved; opening journal; duplicate; invalid amount; account collision; rollback; function privileges';
END $$;
