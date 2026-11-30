-- Isolated PostgreSQL rehearsal only. Not an authorized hosted migration.
BEGIN;
DO $$ BEGIN IF current_database()<>'mwd_pickup_fixture' OR current_setting('mwd.disposable_fixture',true) IS DISTINCT FROM 'pickup-session-20261130' THEN RAISE EXCEPTION 'DISPOSABLE_FIXTURE_REQUIRED'; END IF; END $$;
CREATE TEMP TABLE pickup_acl_before ON COMMIT DROP AS SELECT oid,proacl,proowner FROM pg_proc WHERE oid IN (to_regprocedure('public.mwd_pickup_cancel_demo(uuid)'),to_regprocedure('public.mwd_pickup_create_demo(text,bigint,uuid)'),to_regprocedure('public.mwd_pickup_my_orders_demo()'));
CREATE OR REPLACE FUNCTION public.mwd_pickup_cancel_demo(p_order_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_user uuid := auth.uid(); v_order mwd_pickup_private.demo_orders%rowtype;
begin
  if v_user is null or not mwd_pickup_private.has_live_reservation_session_v1() then raise exception 'Inicia sesión' using errcode='42501'; end if;
  if p_order_id is null then raise exception 'Falta referencia' using errcode='22023'; end if;
  select * into v_order from mwd_pickup_private.demo_orders o
    where o.id=p_order_id and o.sender_user_id=v_user for update;
  if not found then raise exception 'Orden de prueba no disponible' using errcode='22023'; end if;
  if v_order.status='cancelled' then
    return jsonb_build_object('status','already_cancelled','orderId',v_order.id);
  end if;
  if v_order.status<>'pending' then
    raise exception 'La orden ya no permite cancelación' using errcode='22023';
  end if;
  update mwd_pickup_private.demo_orders set status='cancelled'
    where id=v_order.id;
  insert into mwd_pickup_private.demo_order_events(order_id,event_kind,actor_id)
    values(v_order.id,'cancelled',v_user);
  return jsonb_build_object('status','cancelled','orderId',v_order.id,
    'realPaymentsEnabled',false);
end; $function$;

CREATE OR REPLACE FUNCTION public.mwd_pickup_create_demo(p_destination_country text, p_amount_cents bigint, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user uuid := auth.uid();
  v_existing mwd_pickup_private.demo_orders%rowtype;
  v_new mwd_pickup_private.demo_orders%rowtype;
  v_code text;
begin
  if v_user is null or not mwd_pickup_private.has_live_reservation_session_v1() then
    raise exception 'Inicia sesión' using errcode='42501';
  end if;
  if p_destination_country is null or p_destination_country !~ '^[A-Z]{2}$'
     or p_amount_cents is null or p_amount_cents not between 100 and 100000
     or p_request_id is null then
    raise exception 'Importe o país inválido para simulación' using errcode='22023';
  end if;

  -- Serialize new requests per user to prevent parallel limit bypass.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text, 4107));

  select * into v_existing from mwd_pickup_private.demo_orders o
   where o.sender_user_id=v_user and o.client_request_id=p_request_id;
  if found then
    if v_existing.amount_cents<>p_amount_cents or
       v_existing.destination_country<>p_destination_country then
      raise exception 'Identificador reutilizado con datos diferentes'
        using errcode='22023';
    end if;
    return jsonb_build_object('status','already_created','orderId',v_existing.id,
      'pickupCode',null,'expiresAt',v_existing.expires_at,
      'realPaymentsEnabled',false);
  end if;

  if not exists (select 1 from mwd_finance_private.demo_fee_routes r where r.origin_country='US' and r.destination_country=p_destination_country and r.simulator_enabled is true and r.real_payments_enabled is false) then
    raise exception 'Ruta de simulación no disponible' using errcode='22023';
  end if;

  if (select count(*) from mwd_pickup_private.demo_orders o
      where o.sender_user_id=v_user
        and o.created_at > clock_timestamp()-interval '1 hour') >= 5 then
    raise exception 'Límite de 5 órdenes ficticias por hora. Intenta más tarde.'
      using errcode='P0001';
  end if;

  v_code := 'SIM-' || upper(encode(extensions.gen_random_bytes(16),'hex'));
  insert into mwd_pickup_private.demo_orders
    (sender_user_id,client_request_id,destination_country,amount_cents,
     pickup_code_sha256,expires_at)
  values (v_user,p_request_id,p_destination_country,p_amount_cents,
          encode(extensions.digest(v_code,'sha256'),'hex'),
          clock_timestamp()+interval '24 hours')
  on conflict (sender_user_id,client_request_id) do nothing
  returning * into v_new;

  if v_new.id is null then
    select * into v_existing from mwd_pickup_private.demo_orders o
      where o.sender_user_id=v_user and o.client_request_id=p_request_id;
    if v_existing.id is null or v_existing.amount_cents<>p_amount_cents
       or v_existing.destination_country<>p_destination_country then
      raise exception 'Solicitud duplicada inconsistente' using errcode='22023';
    end if;
    return jsonb_build_object('status','already_created','orderId',v_existing.id,
      'pickupCode',null,'expiresAt',v_existing.expires_at,
      'realPaymentsEnabled',false);
  end if;

  insert into mwd_pickup_private.demo_order_events(order_id,event_kind,actor_id)
  values (v_new.id,'created',v_user);
  return jsonb_build_object('status','created','orderId',v_new.id,
    'pickupCode',v_code,'expiresAt',v_new.expires_at,
    'amountCents',p_amount_cents,'destinationCountry',p_destination_country,
    'realPaymentsEnabled',false,'isFunded',false,'canPayOut',false);
end; $function$;

CREATE OR REPLACE FUNCTION public.mwd_pickup_my_orders_demo()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_user uuid := auth.uid(); v_data jsonb;
begin
  if v_user is null or not mwd_pickup_private.has_live_reservation_session_v1() then raise exception 'Inicia sesión' using errcode='42501'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'orderId',o.id,'destinationCountry',o.destination_country,
    'amountCents',o.amount_cents,'currency',o.currency_code,
    'status',case when o.status='pending' and o.expires_at<=now()
       then 'expired' else o.status end,
    'createdAt',o.created_at,'expiresAt',o.expires_at,
    'processedAt',o.processed_at
  ) order by o.created_at desc),'[]'::jsonb) into v_data
  from (select * from mwd_pickup_private.demo_orders
        where sender_user_id=v_user order by created_at desc limit 50) o;
  return v_data;
end; $function$;

DO $$ BEGIN IF (SELECT count(*) FROM pickup_acl_before)<>3 OR (SELECT count(*) FROM pickup_acl_before b JOIN pg_proc p USING(oid) WHERE b.proacl IS NOT DISTINCT FROM p.proacl AND b.proowner=p.proowner AND NOT has_function_privilege('anon',p.oid,'EXECUTE') AND has_function_privilege('authenticated',p.oid,'EXECUTE'))<>3 THEN RAISE EXCEPTION 'ACL_CHANGED'; END IF; END $$;
COMMIT;
