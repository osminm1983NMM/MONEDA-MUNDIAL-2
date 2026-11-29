-- Negative authorization test only. Synthetic claims, no actual login or real user.
-- READ ONLY ensures any unexpected write cannot persist.
BEGIN READ ONLY;
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000099","role":"authenticated","is_anonymous":false}',true);
SET LOCAL ROLE authenticated;
DO $test$
DECLARE f record; passed integer:=0; message_text text;
BEGIN
 IF auth.uid() IS DISTINCT FROM '00000000-0000-4000-8000-000000000099'::uuid THEN RAISE EXCEPTION 'SYNTHETIC_IDENTITY_NOT_SET'; END IF;
 FOR f IN SELECT p.proname,coalesce((SELECT string_agg('NULL::'||format_type(a.typ,NULL),',' ORDER BY a.ord) FROM unnest(p.proargtypes::oid[]) WITH ORDINALITY a(typ,ord)),'') AS args
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.proname LIKE 'mwd_owner_%' ORDER BY p.proname
 LOOP
  BEGIN
   EXECUTE format('SELECT public.%I(%s)',f.proname,f.args);
   RAISE EXCEPTION 'OWNER_RPC_UNEXPECTED_SUCCESS: %',f.proname;
  EXCEPTION WHEN insufficient_privilege THEN
   GET STACKED DIAGNOSTICS message_text=MESSAGE_TEXT;
   IF message_text NOT IN ('Acceso exclusivo del propietario','Acceso exclusivo del propietario a remesas ficticias','Solo el propietario puede consultar este catálogo','Acceso denegado','Solo el propietario puede cambiar tarifas ficticias') THEN RAISE EXCEPTION 'UNEXPECTED_DENIAL: %',f.proname; END IF;
   passed:=passed+1;
  END;
 END LOOP;
 IF passed<>38 THEN RAISE EXCEPTION 'UNEXPECTED_OWNER_RPC_COUNT: %',passed; END IF;
END $test$;
RESET ROLE;
SELECT 'PASS: 38 owner endpoints denied synthetic non-owner before processing' AS result;
ROLLBACK;
