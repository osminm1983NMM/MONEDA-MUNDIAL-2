-- Isolated fixture only, transaction owned by caller.
DO $$ BEGIN IF current_database()<>'mwd_joint_session_fixture' OR current_setting('mwd.disposable_fixture',true) IS DISTINCT FROM 'joint-session-20261130' THEN RAISE EXCEPTION 'DISPOSABLE_FIXTURE_REQUIRED'; END IF; END $$;
DROP POLICY mwd_require_live_session ON public.mwd_admin_roles;
DROP POLICY mwd_require_live_session ON public.mwd_merchants;
DROP POLICY mwd_require_live_session ON public.mwd_operations;
DROP POLICY mwd_require_live_session ON public.mwd_payment_requests;
DROP POLICY mwd_require_live_session ON public.mwd_profiles;
DROP POLICY mwd_require_live_session ON public.mwd_wallets;
REVOKE EXECUTE ON FUNCTION mwd_pickup_private.has_live_reservation_session_v1() FROM authenticated;
