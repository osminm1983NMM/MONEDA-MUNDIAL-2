-- DEMO candidate for isolated PostgreSQL rehearsal ONLY. Not a hosted migration.
-- Source definitions from DEMO catalog on 2026-11-30; changes restricted to clock calls.
-- The fixture must be provisioned separately, with matching original functions and ACL.
-- Do not set the disposable marker on any shared or hosted database.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='20s';
DO $isolation$
BEGIN
 IF current_database()<>'mwd_pickup_expiry_fixture'
 OR (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database())
    IS DISTINCT FROM 'MWD_DISPOSABLE_PICKUP_EXPIRY_20261130'
 THEN RAISE EXCEPTION 'DISPOSABLE_PICKUP_EXPIRY_FIXTURE_REQUIRED'; END IF;
END $isolation$;
CREATE TEMP TABLE pickup_expiry_expected(signature text PRIMARY KEY, fingerprint text NOT NULL) ON COMMIT DROP;
INSERT INTO pickup_expiry_expected VALUES
 ('public.mwd_owner_cancel_pickup_code_demo(uuid)','a89aaa34a9a065916d832e65742b4e1e'),
 ('public.mwd_owner_issue_pickup_code_demo(uuid,uuid)','2eae584233bef0197ccf98d417c73407'),
 ('public.mwd_owner_mock_beneficiary_check_demo(uuid,uuid)','12b8cb28817e784408ecd4cc2f4d7d50'),
 ('public.mwd_owner_try_pickup_code_demo(uuid,text,uuid)','9c6b85f84dae7b7d9a8f5e507df1e7a2');
CREATE TEMP TABLE pickup_expiry_before ON COMMIT DROP AS
 SELECT p.oid,p.proacl,p.proowner,p.proconfig,p.provolatile,p.prosecdef,p.prolang,p.prorettype,p.proargtypes
 FROM pickup_expiry_expected e JOIN pg_proc p ON p.oid=to_regprocedure(e.signature);
DO $baseline$
BEGIN
 IF (SELECT count(*) FROM pickup_expiry_before)<>4 OR EXISTS(
 SELECT 1 FROM pickup_expiry_expected e LEFT JOIN pg_proc p ON p.oid=to_regprocedure(e.signature)
 WHERE p.oid IS NULL OR md5(pg_get_functiondef(p.oid)) IS DISTINCT FROM e.fingerprint
 OR p.prosecdef IS DISTINCT FROM true OR p.proconfig IS DISTINCT FROM ARRAY['search_path=""']::text[]
 OR pg_get_userbyid(p.proowner) IS DISTINCT FROM 'postgres'
 OR p.provolatile<>'v'
 OR has_function_privilege('anon',p.oid,'EXECUTE')
 OR NOT has_function_privilege('authenticated',p.oid,'EXECUTE'))
 THEN RAISE EXCEPTION 'PICKUP_EXPIRY_BASELINE_MISMATCH'; END IF;
END $baseline$;

CREATE OR REPLACE FUNCTION public.mwd_owner_cancel_pickup_code_demo(p_order_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_actor uuid;v_sample mwd_remittance_demo_private.pickup_code_samples%rowtype;
begin
 v_actor:=mwd_remittance_demo_private.assert_owner();
 if p_order_id is null then raise exception 'Orden requerida' using errcode='22023'; end if;
 select c.* into v_sample from mwd_remittance_demo_private.orders o
 join mwd_remittance_demo_private.payout_assignments a on a.order_id=o.id
 join mwd_remittance_demo_private.pickup_code_samples c on c.assignment_id=a.id
 where o.id=p_order_id for update of c;
 if not found then raise exception 'No hay código de prueba' using errcode='22023'; end if;
 if v_sample.status='cancelled' then
    return jsonb_build_object('status','cancelled','already_processed',true,
     'real_payments_enabled',false,'redeemable',false); end if;
 if v_sample.status='active' and clock_timestamp()>=v_sample.expires_at then
    update mwd_remittance_demo_private.pickup_code_samples
    set status='expired',closed_at=clock_timestamp() where id=v_sample.id;
    insert into mwd_remittance_demo_private.pickup_code_events(sample_id,actor_id,action)
    values(v_sample.id,v_actor,'expired');
    return jsonb_build_object('status','expired','accepted',false,
     'real_payments_enabled',false,'redeemable',false);
 end if;
 if v_sample.status<>'active' then
    raise exception 'No se puede cancelar un código cerrado' using errcode='22023'; end if;
 update mwd_remittance_demo_private.pickup_code_samples
 set status='cancelled',closed_at=clock_timestamp() where id=v_sample.id;
 insert into mwd_remittance_demo_private.pickup_code_events(sample_id,actor_id,action)
 values(v_sample.id,v_actor,'cancelled');
 return jsonb_build_object('status','cancelled','real_payments_enabled',false,'redeemable',false);
end; $function$;

CREATE OR REPLACE FUNCTION public.mwd_owner_issue_pickup_code_demo(p_order_id uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_actor uuid;
 v_order mwd_remittance_demo_private.orders%rowtype;
 v_assignment mwd_remittance_demo_private.payout_assignments%rowtype;
 v_existing mwd_remittance_demo_private.pickup_code_samples%rowtype;
 v_id uuid;
 v_token text;
begin
 v_actor:=mwd_remittance_demo_private.assert_owner();
 if p_order_id is null or p_request_id is null then
   raise exception 'Parámetros inválidos' using errcode='22023';
 end if;
 select * into v_order from mwd_remittance_demo_private.orders
 where id=p_order_id for update;
 if not found then raise exception 'Remesa ficticia inexistente' using errcode='22023'; end if;
 select * into v_assignment from mwd_remittance_demo_private.payout_assignments
 where order_id=p_order_id for update;
 if not found or v_assignment.status<>'planned' or v_order.status<>'simulated'
 then raise exception 'Se requiere una remesa simulada y sucursal candidata pendiente'
 using errcode='22023'; end if;
 select * into v_existing from mwd_remittance_demo_private.pickup_code_samples
 where assignment_id=v_assignment.id for update;
 if found then
   if v_existing.issue_request_id=p_request_id then
     -- Nunca se vuelve a revelar el secreto al reintentar.
     return jsonb_build_object('id',v_existing.id,'status',v_existing.status,
       'already_processed',true,'code','NOT_REISSUED',
       'real_payments_enabled',false,'redeemable',false);
   end if;
   raise exception 'Ya existe un código de muestra; no puede regenerarse'
     using errcode='22023';
 end if;

 v_token:='DEMO-'||upper(replace(gen_random_uuid()::text,'-',''));
 insert into mwd_remittance_demo_private.pickup_code_samples
   (assignment_id,token_sha256,issue_request_id,created_by,expires_at)
 values (v_assignment.id,
   encode(sha256(convert_to('mwd-pickup-demo-v1:'||v_token,'UTF8')),'hex'),
   p_request_id,v_actor,clock_timestamp()+interval '30 minutes')
 returning id into v_id;
 insert into mwd_remittance_demo_private.pickup_code_events(sample_id,actor_id,action)
 values (v_id,v_actor,'issued');
 return jsonb_build_object('id',v_id,'status','active',
   'demo_code_once',v_token,'expires_in_minutes',30,
   'real_payments_enabled',false,'redeemable',false);
end; $function$;

CREATE OR REPLACE FUNCTION public.mwd_owner_mock_beneficiary_check_demo(p_order_id uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_actor uuid;
 v_sample mwd_remittance_demo_private.pickup_code_samples%rowtype;
begin
 v_actor:=mwd_remittance_demo_private.assert_owner();
 if p_order_id is null or p_request_id is null then
   raise exception 'Parámetros inválidos' using errcode='22023'; end if;
 select c.* into v_sample from mwd_remittance_demo_private.orders o
 join mwd_remittance_demo_private.payout_assignments a on a.order_id=o.id
 join mwd_remittance_demo_private.pickup_code_samples c on c.assignment_id=a.id
 where o.id=p_order_id for update of c;
 if not found then raise exception 'Código ficticio inexistente' using errcode='22023'; end if;
 if v_sample.identity_check_request_id=p_request_id
 then return jsonb_build_object('status',case when v_sample.status='active' and clock_timestamp()>=v_sample.expires_at then 'expired' else v_sample.status end,'already_processed',true,
    'identity_real_verified',false,'identity_check_simulated',true,
    'real_payments_enabled',false,'redeemable',false); end if;
 if v_sample.status<>'active' or clock_timestamp()>=v_sample.expires_at then
   raise exception 'Código ficticio vencido o bloqueado' using errcode='22023'; end if;
 if v_sample.identity_check_simulated_at is not null then
   raise exception 'La comprobación ficticia ya se realizó' using errcode='22023'; end if;
 update mwd_remittance_demo_private.pickup_code_samples
 set identity_check_simulated_at=clock_timestamp(),identity_check_request_id=p_request_id
 where id=v_sample.id;
 insert into mwd_remittance_demo_private.pickup_code_events(sample_id,actor_id,action)
 values(v_sample.id,v_actor,'mock_identity_checked');
 return jsonb_build_object('status','active','identity_check_simulated',true,
   'identity_real_verified',false,'real_payments_enabled',false,'redeemable',false);
end; $function$;

CREATE OR REPLACE FUNCTION public.mwd_owner_try_pickup_code_demo(p_order_id uuid, p_demo_code text, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_actor uuid;
 v_sample mwd_remittance_demo_private.pickup_code_samples%rowtype;
 v_cached jsonb;
 v_cached_fingerprint text;
 v_fingerprint text;
 v_result jsonb;
 v_hash text;
 v_tries integer;
 v_new_status text;
begin
 v_actor:=mwd_remittance_demo_private.assert_owner();
 if p_order_id is null or p_request_id is null or
    (p_demo_code is not null and char_length(p_demo_code)>128) then
   raise exception 'Parámetros inválidos' using errcode='22023'; end if;
 -- Vincula cada UUID a los mismos bytes del código DEMO (sin guardarlos).
 v_fingerprint:=encode(sha256(convert_to(
   'mwd-pickup-demo-request-v2:'||
   case when p_demo_code is null then 'N:' else 'T:'||p_demo_code end,
   'UTF8')),'hex');
 select c.* into v_sample from mwd_remittance_demo_private.orders o
 join mwd_remittance_demo_private.payout_assignments a on a.order_id=o.id
 join mwd_remittance_demo_private.pickup_code_samples c on c.assignment_id=a.id
 where o.id=p_order_id for update of c;
 if not found then raise exception 'No existe código ficticio' using errcode='22023'; end if;
 -- FOR UPDATE serializa intentos concurrentes. Solo se recupera un mismo
 -- UUID si corresponde al mismo código; los intentos legados fallan cerrado.
 select a.result,a.request_fingerprint into v_cached,v_cached_fingerprint
 from mwd_remittance_demo_private.pickup_code_attempts a
 where a.sample_id=v_sample.id and a.request_id=p_request_id;
 if found then
   if v_cached_fingerprint is null or v_cached_fingerprint<>v_fingerprint then
     raise exception 'Clave de reintento reutilizada con datos distintos'
       using errcode='22023';
   end if;
   return v_cached || jsonb_build_object('already_processed',true);
 end if;
 if v_sample.status<>'active' then
   return jsonb_build_object('status',v_sample.status,'accepted',false,
     'real_payments_enabled',false,'redeemable',false);
 end if;
 if clock_timestamp()>=v_sample.expires_at then
   update mwd_remittance_demo_private.pickup_code_samples
   set status='expired',closed_at=clock_timestamp() where id=v_sample.id;
   insert into mwd_remittance_demo_private.pickup_code_events(sample_id,actor_id,action)
   values(v_sample.id,v_actor,'expired');
   return jsonb_build_object('status','expired','accepted',false,
     'real_payments_enabled',false,'redeemable',false);
 end if;

 -- Se compara sólo en servidor, sin exponer hash ni código almacenado.
 if p_demo_code is null or p_demo_code !~ '^DEMO-[0-9A-F]{32}$' then
   v_hash:=null;
 else
   v_hash:=encode(sha256(convert_to('mwd-pickup-demo-v1:'||p_demo_code,'UTF8')),'hex');
 end if;
 if v_hash is distinct from v_sample.token_sha256 then
   v_tries:=v_sample.failed_attempts+1;
   v_new_status:=case when v_tries>=5 then 'locked' else 'active' end;
   update mwd_remittance_demo_private.pickup_code_samples
   set failed_attempts=v_tries,status=v_new_status,
       closed_at=case when v_new_status='locked' then clock_timestamp() else null end
   where id=v_sample.id;
   insert into mwd_remittance_demo_private.pickup_code_events(sample_id,actor_id,action)
   values(v_sample.id,v_actor,'wrong_code');
   if v_new_status='locked' then
     insert into mwd_remittance_demo_private.pickup_code_events(sample_id,actor_id,action)
     values(v_sample.id,v_actor,'locked');
   end if;
   v_result:=jsonb_build_object('status',v_new_status,'accepted',false,
     'remaining_attempts',5-v_tries,'real_payments_enabled',false,'redeemable',false);
   insert into mwd_remittance_demo_private.pickup_code_attempts(sample_id,request_id,result,request_fingerprint)
   values(v_sample.id,p_request_id,v_result,v_fingerprint);
   return v_result;
 end if;
 if v_sample.identity_check_simulated_at is null then
   v_result:=jsonb_build_object('status','identity_demo_pending','accepted',false,
     'identity_real_verified',false,'real_payments_enabled',false,'redeemable',false);
   insert into mwd_remittance_demo_private.pickup_code_attempts(sample_id,request_id,result,request_fingerprint)
   values(v_sample.id,p_request_id,v_result,v_fingerprint);
   return v_result;
 end if;

 update mwd_remittance_demo_private.pickup_code_samples
 set status='consumed',consume_request_id=p_request_id,closed_at=clock_timestamp()
 where id=v_sample.id;
 insert into mwd_remittance_demo_private.pickup_code_events(sample_id,actor_id,action)
 values(v_sample.id,v_actor,'consumed');
 -- La simulación NO cambia el libro contable ni registra pagos de efectivo.
 v_result:=jsonb_build_object('status','consumed','accepted',true,
   'sample_completed',true,'identity_real_verified',false,
   'money_paid',false,'real_payments_enabled',false,'redeemable',false);
 insert into mwd_remittance_demo_private.pickup_code_attempts(sample_id,request_id,result,request_fingerprint)
 values(v_sample.id,p_request_id,v_result,v_fingerprint);
 return v_result;
end; $function$;

DO $post$
BEGIN
 IF (SELECT count(*) FROM pickup_expiry_before b JOIN pg_proc p USING(oid)
 WHERE b.proacl IS NOT DISTINCT FROM p.proacl AND b.proowner=p.proowner
 AND b.proconfig IS NOT DISTINCT FROM p.proconfig AND b.provolatile=p.provolatile
 AND b.prosecdef=p.prosecdef AND b.prolang=p.prolang AND b.prorettype=p.prorettype
 AND b.proargtypes=p.proargtypes
 AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
 AND has_function_privilege('authenticated',p.oid,'EXECUTE')
 AND position('clock_timestamp()' in p.prosrc)>0
 AND position('now()' in p.prosrc)=0)<>4
 THEN RAISE EXCEPTION 'PICKUP_EXPIRY_POSTCHECK_FAILED'; END IF;
END $post$;
-- Commit ONLY to the dedicated disposable fixture so a second connection can
-- validate row-lock timing. No production/hosted use.
COMMIT;
