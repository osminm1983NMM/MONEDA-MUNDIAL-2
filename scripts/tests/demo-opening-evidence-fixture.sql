\set ON_ERROR_STOP on
-- Disposable PostgreSQL fixture only. Never use on a hosted database.
\ir demo-wallet-opening-fixture.sql
ALTER TABLE public.mwd_wallets ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE mwd_finance_private.ledger_transactions ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE mwd_finance_private.ledger_entries ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();
-- Existing fixture inserted its valid wallet before adding timestamp fields;
-- align its synthetic times deliberately, without implying historical evidence.
UPDATE mwd_finance_private.ledger_transactions t SET created_at=w.created_at
FROM public.mwd_wallets w WHERE t.external_reference='mwd-demo-opening:'||w.user_id::text;
UPDATE mwd_finance_private.ledger_entries e SET created_at=t.created_at
FROM mwd_finance_private.ledger_transactions t WHERE t.id=e.transaction_id;
-- Model zero movements; balance change without journal is an intentional mismatch.
CREATE VIEW mwd_finance_private.demo_wallet_reconciliation_v1 AS
 SELECT user_id,balance_cents AS implied_opening_cents FROM public.mwd_wallets;
INSERT INTO public.mwd_wallets(user_id) VALUES
 ('00000000-0000-4000-8000-000000000005'),
 ('00000000-0000-4000-8000-000000000006');
UPDATE public.mwd_wallets SET created_at=created_at-interval '1 day'
 WHERE user_id='00000000-0000-4000-8000-000000000005';
UPDATE public.mwd_wallets SET balance_cents=balance_cents-1
 WHERE user_id='00000000-0000-4000-8000-000000000006';
-- The workflow runs the exact committed read-only diagnostic after this fixture.
