-- Candidate for dedicated disposable PostgreSQL only. No hosted installation.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='20s';
DO $guard$
BEGIN
 IF current_database()<>'mwd_partner_concurrency_fixture'
 OR (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database())
 IS DISTINCT FROM 'MWD_DISPOSABLE_PARTNER_CONCURRENCY_20261130'
 THEN RAISE EXCEPTION 'DISPOSABLE_PARTNER_FIXTURE_REQUIRED'; END IF;
END $guard$;
CREATE TEMP TABLE partner_expected(signature text PRIMARY KEY, fingerprint text NOT NULL) ON COMMIT DROP;
INSERT INTO partner_expected VALUES
 ('public.mwd_owner_agent_access_demo(uuid,uuid,text,text,integer)','280856ac566d6943b9207eb874737d06'),
 ('public.mwd_owner_assign_payout_design_demo(uuid,uuid,uuid,uuid)','806318b859471622b993f4cdd43ce31f'),
 ('public.mwd_owner_partner_set_status_demo(uuid,text)','ee5f1eabe098dccf0de9242c3c685c85');
CREATE TEMP TABLE partner_before ON COMMIT DROP AS
 SELECT p.oid,p.proacl,p.proowner,p.proconfig,p.provolatile,p.prosecdef,p.prolang,p.prorettype,p.proargtypes
 FROM partner_expected e JOIN pg_proc p ON p.oid=to_regprocedure(e.signature);
DO $baseline$
BEGIN
 IF (SELECT count(*) FROM partner_before)<>3 OR EXISTS(
 SELECT 1 FROM partner_expected e LEFT JOIN pg_proc p ON p.oid=to_regprocedure(e.signature)
 WHERE p.oid IS NULL OR md5(pg_get_functiondef(p.oid)) IS DISTINCT FROM e.fingerprint
 OR p.prosecdef IS DISTINCT FROM true OR p.proconfig IS DISTINCT FROM ARRAY['search_path=""']::text[]
 OR pg_get_userbyid(p.proowner) IS DISTINCT FROM 'postgres'
 OR p.provolatile<>'v' OR has_function_privilege('anon',p.oid,'EXECUTE')
 OR NOT has_function_privilege('authenticated',p.oid,'EXECUTE'))
 THEN RAISE EXCEPTION 'PARTNER_BASELINE_MISMATCH'; END IF;
END $baseline$;

CREATE OR REPLACE FUNCTION public.mwd_owner_agent_access_demo(p_user_id uuid, p_partner_id uuid, p_action text, p_reason text, p_valid_days integer DEFAULT 14)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_actor uuid;
 v_previous mwd_agents_private.demo_assignments%rowtype;
 v_new_id uuid;
 v_status text;
 v_expiry timestamptz;
 v_reason text:=btrim(coalesce(p_reason,''));
begin
 v_actor:=mwd_partners_private.assert_owner();
 if p_user_id is null or p_partner_id is null
    or p_user_id=v_actor
    or p_action is null or p_action not in ('enable','suspend','revoke')
    or p_valid_days is null or p_valid_days not between 1 and 30
    or char_length(v_reason) not between 10 and 200 then
   raise exception 'Parámetros administrativos no válidos' using errcode='22023';
 end if;
 if not exists(select 1 from auth.users where id=p_user_id) then
   raise exception 'La cuenta de prueba no existe' using errcode='22023';
 end if;
 -- Serialize with archive, location edits and initial agent grants.
 perform 1 from mwd_partners_private.partners p
   where p.id=p_partner_id and p.review_status<>'archived' for update;
 if not found then
   raise exception 'Institución candidata no disponible' using errcode='22023';
 end if;

 v_status:=case p_action when 'enable' then 'active'
    when 'suspend' then 'suspended' else 'revoked' end;
 v_expiry:=clock_timestamp()+make_interval(days=>p_valid_days);

 select * into v_previous from mwd_agents_private.demo_assignments
   where user_id=p_user_id and partner_id=p_partner_id for update;
 if not found then
   if p_action <> 'enable' then
     raise exception 'No hay permiso de prueba previo' using errcode='22023';
   end if;
   insert into mwd_agents_private.demo_assignments
     (user_id,partner_id,status,expires_at,created_by,updated_by)
   values(p_user_id,p_partner_id,v_status,v_expiry,v_actor,v_actor)
   returning id into v_new_id;
 else
   v_new_id:=v_previous.id;
   update mwd_agents_private.demo_assignments
     set status=v_status,
         expires_at=case when p_action='enable' then v_expiry else expires_at end,
         updated_by=v_actor,updated_at=clock_timestamp()
   where id=v_new_id;
 end if;

 insert into mwd_agents_private.demo_assignment_audit
   (assignment_id,actor_id,previous_status,new_status,reason)
 values(v_new_id,v_actor,v_previous.status,v_status,v_reason);

 return jsonb_build_object('status',v_status,'assignmentId',v_new_id,
   'readOnly',true,'canViewOrders',false,'canSimulatePickup',false,
   'realPaymentsEnabled',false);
end; $function$;

CREATE OR REPLACE FUNCTION public.mwd_owner_assign_payout_design_demo(p_order_id uuid, p_partner_id uuid, p_location_id uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_actor uuid;
 v_order mwd_remittance_demo_private.orders%rowtype;
 v_partner mwd_partners_private.partners%rowtype;
 v_location mwd_partners_private.locations%rowtype;
 v_existing mwd_remittance_demo_private.payout_assignments%rowtype;
 v_id uuid;
begin
 v_actor:=mwd_remittance_demo_private.assert_owner();
 if p_order_id is null or p_partner_id is null or p_location_id is null
    or p_request_id is null then
    raise exception 'Parámetros de asociación ficticia inválidos' using errcode='22023';
 end if;

 -- Bloqueo de orden: evita dos asignaciones concurrentes al mismo envío.
 select * into v_order from mwd_remittance_demo_private.orders
 where id=p_order_id for update;
 if not found then raise exception 'Remesa ficticia inexistente' using errcode='22023'; end if;
 select * into v_existing from mwd_remittance_demo_private.payout_assignments
 where order_id=p_order_id for update;
 if found then
   if v_existing.assignment_request_id=p_request_id and
      v_existing.partner_id=p_partner_id and v_existing.location_id=p_location_id then
     return jsonb_build_object('id',v_existing.id,'status',v_existing.status,
       'already_processed',true,'real_payments_enabled',false,'redeemable',false);
   end if;
   raise exception 'Remesa ficticia ya asignada; no se permite duplicar'
      using errcode='22023';
 end if;
 if v_order.status<>'review' then
   raise exception 'La remesa ficticia debe estar en revisión' using errcode='22023';
 end if;

 select * into v_partner from mwd_partners_private.partners
 where id=p_partner_id for share;
 if not found or v_partner.review_status<>'documented'
    or v_partner.country_code<>v_order.destination_country then
   raise exception 'El candidato no corresponde al destino o requiere revisión documental'
     using errcode='22023';
 end if;
 select * into v_location from mwd_partners_private.locations
 where id=p_location_id for share;
 if not found or v_location.partner_id<>v_partner.id or
   v_location.review_status<>'draft' then
   raise exception 'Sucursal propuesta inválida para el candidato'
      using errcode='22023';
 end if;

 -- No existe identidad verificada, autorización de agente ni traslado de fondos.
 insert into mwd_remittance_demo_private.payout_assignments(
   order_id,partner_id,location_id,currency_code,created_by,assignment_request_id)
 values(p_order_id,p_partner_id,p_location_id,v_location.currency_code,v_actor,p_request_id)
 returning id into v_id;
 insert into mwd_remittance_demo_private.payout_events(
   assignment_id,actor_id,request_id,event_type)
 values(v_id,v_actor,p_request_id,'assigned');
 return jsonb_build_object('id',v_id,'status','planned',
   'already_processed',false,'real_payments_enabled',false,'redeemable',false);
end; $function$;

CREATE OR REPLACE FUNCTION public.mwd_owner_partner_set_status_demo(p_partner_id uuid, p_new_status text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_actor uuid;
  v_before text;
begin
  v_actor := mwd_partners_private.assert_owner();
  select p.review_status into v_before
    from mwd_partners_private.partners p
    where p.id=p_partner_id for update;
  if not found then
    raise exception 'Socio inexistente' using errcode='22023';
  end if;
  if p_new_status is null or not (
    (v_before in ('draft','needs_changes') and p_new_status='under_review')
    or (v_before='under_review' and p_new_status in ('needs_changes','documented'))
    or (v_before='documented' and p_new_status='archived')
  ) then
    raise exception 'Transición de revisión no permitida' using errcode='22023';
  end if;
  update mwd_partners_private.partners p
    set review_status=p_new_status, updated_by=v_actor, updated_at=now()
    where p.id=p_partner_id;
  return jsonb_build_object('id',p_partner_id,'review_status',p_new_status,
    'real_payouts_enabled',false);
end; $function$;

DO $post$
BEGIN
 IF (SELECT count(*) FROM partner_before b JOIN pg_proc p USING(oid)
 WHERE b.proacl IS NOT DISTINCT FROM p.proacl AND b.proowner=p.proowner
 AND b.proconfig IS NOT DISTINCT FROM p.proconfig AND b.provolatile=p.provolatile
 AND b.prosecdef=p.prosecdef AND b.prolang=p.prolang AND b.prorettype=p.prorettype
 AND b.proargtypes=p.proargtypes
 AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
 AND has_function_privilege('authenticated',p.oid,'EXECUTE'))<>3
 THEN RAISE EXCEPTION 'PARTNER_POSTCHECK_FAILED'; END IF;
END $post$;
-- Commit only on the isolated fixture for subsequent concurrency checks.
COMMIT;
