-- PROPOSAL ONLY: DEMO reservation API for authenticated wallet owners.
-- Requires reservation core and debit integration. No creation, settlement, provider or real-money API.
-- Test in disposable PostgreSQL and hosted Auth before deployment.
BEGIN;
CREATE FUNCTION public.mwd_demo_reservation_wallet_v1()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE u uuid:=auth.uid(); w public.mwd_wallets%ROWTYPE;
BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Debes iniciar sesion' USING ERRCODE='42501'; END IF;
 SELECT * INTO w FROM public.mwd_wallets WHERE user_id=u;
 IF NOT FOUND THEN RAISE EXCEPTION 'Cuenta de prueba no disponible'; END IF;
 RETURN jsonb_build_object('currency','MWD','demoOnly',true,'realPaymentsEnabled',false,
 'total_cents',w.balance_cents,'reserved_cents',w.reserved_cents,'available_cents',w.balance_cents-w.reserved_cents);
END $fn$;
CREATE FUNCTION public.mwd_demo_reservation_list_v1(p_limit integer DEFAULT 50,p_before_at timestamptz DEFAULT NULL,p_before_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE u uuid:=auth.uid(); result jsonb;
BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Debes iniciar sesion' USING ERRCODE='42501'; END IF;
 IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 OR ((p_before_at IS NULL)<>(p_before_id IS NULL)) THEN
  RAISE EXCEPTION 'Invalid reservation page' USING ERRCODE='22023';
 END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC,x.id DESC),'[]'::jsonb) INTO result
 FROM (SELECT id,amount_cents,currency_code,status,created_at,expires_at,released_at
 FROM mwd_pickup_private.demo_mwd_reservations
 WHERE user_id=u AND (p_before_at IS NULL OR (created_at,id)<(p_before_at,p_before_id))
 ORDER BY created_at DESC,id DESC LIMIT p_limit) x;
 RETURN jsonb_build_object('demoOnly',true,'realPaymentsEnabled',false,'items',result);
END $fn$;
CREATE FUNCTION public.mwd_demo_reservation_cancel_v1(p_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE u uuid:=auth.uid(); s text;
BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Debes iniciar sesion' USING ERRCODE='42501'; END IF;
 IF p_id IS NULL THEN RAISE EXCEPTION 'Invalid reservation' USING ERRCODE='22023'; END IF;
 s:=mwd_pickup_private.release_mwd_demo_v1(u,p_id,'cancelled');
 RETURN jsonb_build_object('id',p_id,'status',s,'demoOnly',true,'realPaymentsEnabled',false);
END $fn$;
REVOKE ALL ON FUNCTION public.mwd_demo_reservation_wallet_v1() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.mwd_demo_reservation_list_v1(integer,timestamptz,uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.mwd_demo_reservation_cancel_v1(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mwd_demo_reservation_wallet_v1() TO authenticated;
GRANT EXECUTE ON FUNCTION public.mwd_demo_reservation_list_v1(integer,timestamptz,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mwd_demo_reservation_cancel_v1(uuid) TO authenticated;
COMMIT;
-- Before deployment: real JWT/session revocation tests, anonymous-sign-in policy,
-- auth role grants, rate limits, Android data validation, audit/advisors.
-- Only the existing DEMO ownership model is used here; no claim of live session revocation.
