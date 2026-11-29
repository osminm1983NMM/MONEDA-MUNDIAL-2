\set ON_ERROR_STOP on
-- Rehearsal only; preserves all reservation history and tables.
-- This reversal is intentionally forbidden if any hold or client grant remains.
BEGIN;
DO $$ BEGIN
 IF current_database()<>'mwd_install_fixture' THEN RAISE EXCEPTION 'REHEARSAL_DATABASE_REQUIRED'; END IF;
END $$;
LOCK TABLE public.mwd_wallets IN ACCESS EXCLUSIVE MODE;
LOCK TABLE mwd_pickup_private.demo_mwd_reservations IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.mwd_wallets WHERE reserved_cents<>0)
 OR EXISTS(SELECT 1 FROM mwd_pickup_private.demo_mwd_reservations WHERE status='held')
 OR EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname LIKE 'mwd_demo_reservation_%_v1' AND (has_function_privilege('anon',p.oid,'EXECUTE') OR has_function_privilege('authenticated',p.oid,'EXECUTE')))
 THEN RAISE EXCEPTION 'ROLLBACK_BLOCKED_ACTIVE_HOLDS_OR_GRANTS'; END IF;
END $$;
\ir ../proposals/demo-reservation-original-debits.sql
-- Leave the reservation constraint, tables, and history in place.
-- A future reactivation requires restoring the guarded debit functions first.
COMMIT;
