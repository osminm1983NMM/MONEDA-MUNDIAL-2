-- Isolated rehearsal only. Not an authorized hosted migration.
BEGIN;
DO $$ BEGIN IF current_database()<>'mwd_rls_session_fixture' OR current_setting('mwd.disposable_fixture',true) IS DISTINCT FROM 'direct-table-session-20261130' THEN RAISE EXCEPTION 'DISPOSABLE_FIXTURE_REQUIRED'; END IF; END $$;
-- Policies bind the helper by OID. Grant execution only, not private schema USAGE.
GRANT EXECUTE ON FUNCTION mwd_pickup_private.has_live_reservation_session_v1() TO authenticated;
CREATE POLICY mwd_require_live_session ON public.mwd_admin_roles AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT mwd_pickup_private.has_live_reservation_session_v1())) WITH CHECK ((SELECT mwd_pickup_private.has_live_reservation_session_v1()));
CREATE POLICY mwd_require_live_session ON public.mwd_merchants AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT mwd_pickup_private.has_live_reservation_session_v1())) WITH CHECK ((SELECT mwd_pickup_private.has_live_reservation_session_v1()));
CREATE POLICY mwd_require_live_session ON public.mwd_operations AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT mwd_pickup_private.has_live_reservation_session_v1())) WITH CHECK ((SELECT mwd_pickup_private.has_live_reservation_session_v1()));
CREATE POLICY mwd_require_live_session ON public.mwd_payment_requests AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT mwd_pickup_private.has_live_reservation_session_v1())) WITH CHECK ((SELECT mwd_pickup_private.has_live_reservation_session_v1()));
CREATE POLICY mwd_require_live_session ON public.mwd_profiles AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT mwd_pickup_private.has_live_reservation_session_v1())) WITH CHECK ((SELECT mwd_pickup_private.has_live_reservation_session_v1()));
CREATE POLICY mwd_require_live_session ON public.mwd_wallets AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT mwd_pickup_private.has_live_reservation_session_v1())) WITH CHECK ((SELECT mwd_pickup_private.has_live_reservation_session_v1()));
DO $$ BEGIN IF has_schema_privilege('authenticated','mwd_pickup_private','USAGE') OR has_schema_privilege('anon','mwd_pickup_private','USAGE') OR has_function_privilege('anon','mwd_pickup_private.has_live_reservation_session_v1()','EXECUTE') THEN RAISE EXCEPTION 'PRIVATE_BOUNDARY_CHANGED'; END IF; END $$;
COMMIT;
