-- DEMO read-only activation. No reservations or money movement enabled.
BEGIN;
DO $$ BEGIN
 IF (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname LIKE 'mwd_demo_reservation_%_v1' AND p.prosrc LIKE '%has_live_reservation_session_v1%' AND NOT has_function_privilege('anon',p.oid,'EXECUTE') AND NOT has_function_privilege('authenticated',p.oid,'EXECUTE'))<>4
 OR EXISTS(SELECT 1 FROM mwd_pickup_private.demo_mwd_reservations)
 OR EXISTS(SELECT 1 FROM public.mwd_wallets WHERE reserved_cents<>0)
 THEN RAISE EXCEPTION 'READ_ACTIVATION_PRECONDITION_FAILED'; END IF;
END $$;
GRANT EXECUTE ON FUNCTION public.mwd_demo_reservation_wallet_v1() TO authenticated;
GRANT EXECUTE ON FUNCTION public.mwd_demo_reservation_list_v1(integer,timestamptz,uuid) TO authenticated;
DO $$ BEGIN
 IF NOT has_function_privilege('authenticated','public.mwd_demo_reservation_wallet_v1()','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.mwd_demo_reservation_list_v1(integer,timestamptz,uuid)','EXECUTE')
 OR has_function_privilege('authenticated','public.mwd_demo_reservation_create_v1(uuid,bigint)','EXECUTE')
 OR has_function_privilege('authenticated','public.mwd_demo_reservation_cancel_v1(uuid)','EXECUTE')
 THEN RAISE EXCEPTION 'READ_ACTIVATION_POSTCONDITION_FAILED'; END IF;
END $$;
NOTIFY pgrst, 'reload schema';
COMMIT;
