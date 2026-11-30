-- Isolated rehearsal only. No hosted execution or migration.
BEGIN;
DO $$ BEGIN
 IF current_database()<>'mwd_cancel_fixture' OR current_setting('mwd.disposable_fixture',true) IS DISTINCT FROM 'merchant-cancel-20261130'
 OR to_regprocedure('mwd_pickup_private.has_live_reservation_session_v1()') IS NULL
 OR to_regprocedure('public.mwd_cancel_payment_request_demo(uuid)') IS NULL
 THEN RAISE EXCEPTION 'DISPOSABLE_FIXTURE_REQUIRED'; END IF;
END $$;
CREATE TEMP TABLE cancel_acl_before ON COMMIT DROP AS SELECT oid,proacl,proowner FROM pg_proc WHERE oid=to_regprocedure('public.mwd_cancel_payment_request_demo(uuid)');
CREATE OR REPLACE FUNCTION public.mwd_cancel_payment_request_demo(p_payment_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
declare v_actor uuid := auth.uid(); v_status text;
begin
 if v_actor is null or not mwd_pickup_private.has_live_reservation_session_v1() then raise exception 'Debes iniciar sesion' using errcode='42501'; end if;
 if p_payment_id is null then raise exception 'Solicitud invalida'; end if;
 select status into v_status from public.mwd_payment_requests
 where id=p_payment_id and merchant_user_id=v_actor for update;
 if not found then raise exception 'Solicitud no disponible'; end if;
 if v_status = 'paid' then raise exception 'No se puede cancelar un pago realizado'; end if;
 if v_status = 'pending' then
   update public.mwd_payment_requests set status='cancelled' where id=p_payment_id;
   return jsonb_build_object('status','cancelled','payment_id',p_payment_id);
 end if;
 return jsonb_build_object('status',v_status,'payment_id',p_payment_id);
end $function$;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM cancel_acl_before b JOIN pg_proc p USING(oid) WHERE b.proacl IS NOT DISTINCT FROM p.proacl AND b.proowner=p.proowner)
 OR has_function_privilege('anon','public.mwd_cancel_payment_request_demo(uuid)','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.mwd_cancel_payment_request_demo(uuid)','EXECUTE')
 THEN RAISE EXCEPTION 'ACL_CHANGED'; END IF;
END $$;
COMMIT;
