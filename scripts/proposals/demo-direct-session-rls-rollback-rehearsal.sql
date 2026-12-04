-- Disposable fixture only. Removes the new restrictive policies, not original policies.
\set ON_ERROR_STOP on
BEGIN;
DO $$ BEGIN IF current_database()<>'mwd_direct_session_fixture' OR current_setting('mwd.disposable_fixture',true) IS DISTINCT FROM 'direct-session-20261203' THEN RAISE EXCEPTION 'DISPOSABLE_FIXTURE_REQUIRED'; END IF; END $$;
DROP POLICY mwd_live_session_required ON public.mwd_wallets;
DROP POLICY mwd_live_session_required ON public.mwd_operations;
DROP POLICY mwd_live_session_required ON public.mwd_admin_roles;
DROP POLICY mwd_live_session_required ON public.mwd_merchants;
DROP POLICY mwd_live_session_required ON public.mwd_payment_requests;
DROP FUNCTION mwd_pickup_private.direct_live_session_v1();
COMMIT;
