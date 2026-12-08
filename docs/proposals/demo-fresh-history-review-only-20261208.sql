-- REVIEW ONLY. Not a migration; never execute on hosted DEMO.
-- Requires the reviewed receipt schema, v1 history contract and private v2
-- fresh-session helper. Do not change the existing STABLE history endpoint.
BEGIN;
DO $review$ BEGIN RAISE EXCEPTION 'MWD_FRESH_HISTORY_REVIEW_ONLY'; END $review$;

-- POST-only RPC candidate: VOLATILE is deliberate. Review PostgREST routing
-- and the existing Android client contract before any later integration.
CREATE OR REPLACE FUNCTION public.mwd_history_receipts_v2_demo()
RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $history$
DECLARE
 v_actor uuid := auth.uid();
 v_history jsonb;
 v_result jsonb;
BEGIN
 IF v_actor IS NULL OR mwd_pickup_private.has_fresh_reservation_session_v2() IS NOT TRUE
 THEN RAISE EXCEPTION 'Sesion de prueba no vigente' USING ERRCODE='42501'; END IF;

 -- Preserve the existing participant-filtered history and legacy contract.
 v_history := public.mwd_history_demo();
 IF pg_catalog.jsonb_typeof(v_history) IS DISTINCT FROM 'array'
 THEN RAISE EXCEPTION 'Historial no verificable' USING ERRCODE='55000'; END IF;
 IF pg_catalog.jsonb_array_length(v_history)>50
 THEN RAISE EXCEPTION 'Historial no verificable' USING ERRCODE='55000'; END IF;
 IF EXISTS (
   SELECT 1 FROM pg_catalog.jsonb_array_elements(v_history) AS e(item)
   WHERE pg_catalog.jsonb_typeof(e.item) IS DISTINCT FROM 'object'
      OR NOT (e.item ? 'is_merchant_payment')
      OR pg_catalog.jsonb_typeof(e.item->'is_merchant_payment') NOT IN ('boolean','null')
      OR ((e.item->>'source_user_id') IS DISTINCT FROM v_actor::text
          AND (e.item->>'destination_user_id') IS DISTINCT FROM v_actor::text)
 ) THEN RAISE EXCEPTION 'Historial no verificable' USING ERRCODE='55000'; END IF;

 SELECT COALESCE(pg_catalog.jsonb_agg(
   pg_catalog.jsonb_build_object(
    'id', e.item->'id', 'kind', e.item->'kind',
    'source_user_id', e.item->'source_user_id',
    'destination_user_id', e.item->'destination_user_id',
    'amount_cents', e.item->'amount_cents', 'created_at', e.item->'created_at',
    'receipt_status', CASE e.item->'is_merchant_payment'
       WHEN 'true'::jsonb THEN 'merchant_verified'
       WHEN 'false'::jsonb THEN 'ordinary'
       ELSE 'legacy_unverified' END
   ) ORDER BY e.ordinality),'[]'::jsonb)
 INTO v_result
 FROM pg_catalog.jsonb_array_elements(v_history) WITH ORDINALITY AS e(item,ordinality);

 IF auth.uid() IS DISTINCT FROM v_actor OR mwd_pickup_private.has_fresh_reservation_session_v2() IS NOT TRUE
 THEN RAISE EXCEPTION 'Sesion de prueba no vigente' USING ERRCODE='42501'; END IF;
 RETURN v_result;
END $history$;
REVOKE ALL ON FUNCTION public.mwd_history_receipts_v2_demo() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mwd_history_receipts_v2_demo() TO authenticated;
-- No direct API grants to either private session helper.
-- Remaining race after the final check is not atomic revocation protection.
ROLLBACK;
