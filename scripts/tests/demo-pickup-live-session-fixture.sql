\set ON_ERROR_STOP on
DO $$ BEGIN IF current_database()<>'mwd_pickup_fixture' THEN RAISE EXCEPTION 'wrong database'; END IF; END $$;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE SCHEMA auth;
CREATE SCHEMA mwd_pickup_private;
CREATE SCHEMA mwd_finance_private;
CREATE SCHEMA extensions;
CREATE EXTENSION pgcrypto WITH SCHEMA extensions;
CREATE TABLE auth.users(id uuid PRIMARY KEY,is_anonymous boolean NOT NULL DEFAULT false,deleted_at timestamptz,banned_until timestamptz);
CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid REFERENCES auth.users(id),not_after timestamptz);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('fixture.user_id',true),'')::uuid $$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('fixture.jwt',true),'')::jsonb,'{}'::jsonb) $$;
CREATE TABLE mwd_finance_private.demo_fee_routes(origin_country text,destination_country text,simulator_enabled boolean,real_payments_enabled boolean);
INSERT INTO mwd_finance_private.demo_fee_routes VALUES ('US','HN',true,false),('US','XX',true,true);
CREATE TABLE mwd_pickup_private.demo_orders(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),sender_user_id uuid NOT NULL,client_request_id uuid NOT NULL,destination_country text,amount_cents bigint,pickup_code_sha256 text,expires_at timestamptz,created_at timestamptz DEFAULT clock_timestamp(),processed_at timestamptz,currency_code text DEFAULT 'MWD',status text DEFAULT 'pending',UNIQUE(sender_user_id,client_request_id));
CREATE TABLE mwd_pickup_private.demo_order_events(order_id uuid,event_kind text,actor_id uuid);
\ir ../proposals/demo-reservation-session-guard.sql
CREATE OR REPLACE FUNCTION public.mwd_pickup_cancel_demo(p_order_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_user uuid := auth.uid(); v_order mwd_pickup_private.demo_orders%rowtype;
begin
  if v_user is null then raise exception 'Inicia sesión' using errcode='42501'; end if;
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
  if v_user is null then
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
  if v_user is null then raise exception 'Inicia sesión' using errcode='42501'; end if;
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
REVOKE ALL ON FUNCTION public.mwd_pickup_cancel_demo(uuid),public.mwd_pickup_create_demo(text,bigint,uuid),public.mwd_pickup_my_orders_demo() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.mwd_pickup_cancel_demo(uuid),public.mwd_pickup_create_demo(text,bigint,uuid),public.mwd_pickup_my_orders_demo() TO authenticated;
SELECT set_config('mwd.disposable_fixture','pickup-session-20261130',false);
\ir ../proposals/demo-pickup-live-session-rehearsal.sql
INSERT INTO auth.users(id) VALUES ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
INSERT INTO auth.sessions(id,user_id) VALUES ('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002');
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000001',false);
SELECT set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000001"}',false);
SET ROLE authenticated;
DO $$ DECLARE j jsonb; k jsonb; BEGIN
 j:=public.mwd_pickup_create_demo('HN',1000,'20000000-0000-4000-8000-000000000001');
 IF j->>'status' IS DISTINCT FROM 'created' OR j->>'realPaymentsEnabled' IS DISTINCT FROM 'false' OR j->>'canPayOut' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'invalid creation'; END IF;
 PERFORM set_config('fixture.order_id',j->>'orderId',false);
 k:=public.mwd_pickup_create_demo('HN',1000,'20000000-0000-4000-8000-000000000001');
 IF k->>'status' IS DISTINCT FROM 'already_created' OR k->>'orderId' IS DISTINCT FROM j->>'orderId' OR k->>'pickupCode' IS NOT NULL THEN RAISE EXCEPTION 'invalid replay'; END IF;
 IF jsonb_array_length(public.mwd_pickup_my_orders_demo())<>1 THEN RAISE EXCEPTION 'list failed'; END IF;
 IF public.mwd_pickup_cancel_demo((j->>'orderId')::uuid)->>'status' IS DISTINCT FROM 'cancelled' THEN RAISE EXCEPTION 'cancel failed'; END IF;
 IF public.mwd_pickup_cancel_demo((j->>'orderId')::uuid)->>'status' IS DISTINCT FROM 'already_cancelled' THEN RAISE EXCEPTION 'cancel replay failed'; END IF;
 BEGIN PERFORM public.mwd_pickup_create_demo('XX',1000,'20000000-0000-4000-8000-000000000002'); RAISE EXCEPTION 'real route accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
END $$;
RESET ROLE;
DELETE FROM auth.sessions WHERE id='10000000-0000-4000-8000-000000000001';
SET ROLE authenticated;
DO $$ BEGIN
 BEGIN PERFORM public.mwd_pickup_create_demo('HN',1000,'20000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'revoked replay'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.mwd_pickup_cancel_demo(current_setting('fixture.order_id')::uuid); RAISE EXCEPTION 'revoked cancel'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.mwd_pickup_my_orders_demo(); RAISE EXCEPTION 'revoked list'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000002',false);
SELECT set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000002"}',false);
DO $$ BEGIN
 IF jsonb_array_length(public.mwd_pickup_my_orders_demo())<>0 THEN RAISE EXCEPTION 'cross-account list'; END IF;
 BEGIN PERFORM public.mwd_pickup_cancel_demo(current_setting('fixture.order_id')::uuid); RAISE EXCEPTION 'cross-account cancellation'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
END $$;
RESET ROLE;
DO $$ BEGIN IF (SELECT count(*) FROM mwd_pickup_private.demo_orders WHERE status='cancelled')<>1 OR (SELECT count(*) FROM mwd_pickup_private.demo_orders)<>1 OR (SELECT count(*) FROM mwd_pickup_private.demo_order_events)<>2 THEN RAISE EXCEPTION 'unexpected mutation'; END IF; END $$;
\echo PASS pickup live session rehearsal
