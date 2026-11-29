-- PROPOSAL ONLY: DEMO wallet opening journal, not an applied migration.
-- Review and test in an isolated DEMO database before deployment.
-- Do not run on the financial LAB or real-money environments.
-- Existing wallets are deliberately NOT backfilled or marked verified.
BEGIN;
-- Ensure the current schema agrees with the reviewed default.
DO $guard$
BEGIN
 IF to_regclass('public.mwd_wallets') IS NULL OR
    to_regclass('mwd_finance_private.ledger_transactions') IS NULL OR
    to_regclass('mwd_pickup_private.demo_orders') IS NULL THEN
   RAISE EXCEPTION 'Unexpected environment';
 END IF;
END
$guard$;
ALTER TABLE mwd_finance_private.ledger_transactions
 DROP CONSTRAINT ledger_transactions_transaction_kind_check,
 ADD CONSTRAINT ledger_transactions_transaction_kind_check
 CHECK (transaction_kind IN ('deposit','withdrawal','wallet_transfer','direct_transfer','fee','reversal','demo_contribution','demo_opening'));
CREATE FUNCTION mwd_finance_private.post_demo_wallet_opening_v1()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $fn$
DECLARE
 v_customer uuid;
 v_issuance uuid;
 v_tx uuid;
BEGIN
 -- Only the fixed fictitious credit created by the signup workflow.
 IF NEW.balance_cents IS DISTINCT FROM 1000000::bigint THEN
   RAISE EXCEPTION 'Unexpected DEMO wallet opening credit' USING ERRCODE='23514';
 END IF;
 INSERT INTO mwd_finance_private.ledger_accounts(account_code,owner_user_id,currency_code,account_type)
 VALUES ('MWD-DEMO-ISSUANCE-OPENING',NULL,'MWD','suspense')
 ON CONFLICT(account_code) DO NOTHING;
 INSERT INTO mwd_finance_private.ledger_accounts(account_code,owner_user_id,currency_code,account_type)
 VALUES ('MWD-DEMO-USER-'||NEW.user_id::text,NEW.user_id,'MWD','customer_liability')
 ON CONFLICT(account_code) DO NOTHING;
 SELECT id INTO STRICT v_issuance FROM mwd_finance_private.ledger_accounts
 WHERE account_code='MWD-DEMO-ISSUANCE-OPENING' AND owner_user_id IS NULL
 AND currency_code='MWD' AND account_type='suspense';
 SELECT id INTO STRICT v_customer FROM mwd_finance_private.ledger_accounts
 WHERE account_code='MWD-DEMO-USER-'||NEW.user_id::text AND owner_user_id=NEW.user_id
 AND currency_code='MWD' AND account_type='customer_liability';
 -- Unique reference: any duplicate aborts the wallet insertion rather than issuing again.
 INSERT INTO mwd_finance_private.ledger_transactions(external_reference,transaction_kind,currency_code,status)
 VALUES ('mwd-demo-opening:'||NEW.user_id::text,'demo_opening','MWD','draft') RETURNING id INTO v_tx;
 INSERT INTO mwd_finance_private.ledger_entries(transaction_id,account_id,entry_side,amount_minor)
 VALUES (v_tx,v_issuance,'debit',NEW.balance_cents),(v_tx,v_customer,'credit',NEW.balance_cents);
 UPDATE mwd_finance_private.ledger_transactions SET status='posted' WHERE id=v_tx;
 RETURN NEW;
END
$fn$;
REVOKE ALL ON FUNCTION mwd_finance_private.post_demo_wallet_opening_v1() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER mwd_demo_wallet_opening_v1 AFTER INSERT ON public.mwd_wallets
FOR EACH ROW EXECUTE FUNCTION mwd_finance_private.post_demo_wallet_opening_v1();
COMMIT;

-- Acceptance checklist in isolated test database:
-- 1. Snapshot counts/balances of pre-existing wallets and ledger before installing.
-- 2. Install proposal; confirm pre-existing data is unchanged.
-- 3. Create a new synthetic auth user through normal signup.
-- 4. Confirm exactly one posted demo_opening with two entries of 1000000 minor units,
--    debit issuance suspense and credit that specific user's liability.
-- 5. Attempt duplicate wallet insert; require rejection and unchanged journal.
-- 6. Attempt non-default wallet opening; require rejection and no partial records.
-- 7. Test normal transfer and contribution after signup; reconcile customer ledger.
-- 8. Verify anonymous/authenticated roles cannot directly execute the trigger function
--    or mutate journal entries or wallet balances.
-- 9. Keep historical five wallets classified as not independently verified.
-- 10. Run security advisors and accounting readiness script before deployment.
