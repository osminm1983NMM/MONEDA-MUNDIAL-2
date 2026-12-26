-- Disposable PostgreSQL 17 only, not an authorized hosted migration.
\set ON_ERROR_STOP on
BEGIN;
DO $$ BEGIN IF current_database()<>'mwd_direct_session_fixture' OR current_setting('mwd.disposable_fixture',true) IS DISTINCT FROM 'direct-session-20261203' THEN RAISE EXCEPTION 'DISPOSABLE_FIXTURE_REQUIRED'; END IF; END $$;
-- A separate, zero-argument boolean helper preserves the original RPC helper ACL.
-- No schema USAGE granted to client roles; policy expressions resolve the function
-- at creation time. No caller-supplied user ID or access to session rows.
CREATE FUNCTION mwd_pickup_private.direct_live_session_v1()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $$ SELECT mwd_pickup_private.has_live_reservation_session_v1() $$;
REVOKE ALL ON FUNCTION mwd_pickup_private.direct_live_session_v1() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION mwd_pickup_private.direct_live_session_v1() TO authenticated;
CREATE POLICY mwd_live_session_required ON public.mwd_wallets AS RESTRICTIVE FOR ALL TO authenticated
 USING ((SELECT mwd_pickup_private.direct_live_session_v1()))
 WITH CHECK ((SELECT mwd_pickup_private.direct_live_session_v1()));
CREATE POLICY mwd_live_session_required ON public.mwd_operations AS RESTRICTIVE FOR ALL TO authenticated
 USING ((SELECT mwd_pickup_private.direct_live_session_v1()))
 WITH CHECK ((SELECT mwd_pickup_private.direct_live_session_v1()));
CREATE POLICY mwd_live_session_required ON public.mwd_admin_roles AS RESTRICTIVE FOR ALL TO authenticated
 USING ((SELECT mwd_pickup_private.direct_live_session_v1()))
 WITH CHECK ((SELECT mwd_pickup_private.direct_live_session_v1()));
CREATE POLICY mwd_live_session_required ON public.mwd_merchants AS RESTRICTIVE FOR ALL TO authenticated
 USING ((SELECT mwd_pickup_private.direct_live_session_v1()))
 WITH CHECK ((SELECT mwd_pickup_private.direct_live_session_v1()));
CREATE POLICY mwd_live_session_required ON public.mwd_payment_requests AS RESTRICTIVE FOR ALL TO authenticated
 USING ((SELECT mwd_pickup_private.direct_live_session_v1()))
 WITH CHECK ((SELECT mwd_pickup_private.direct_live_session_v1()));
COMMIT;
