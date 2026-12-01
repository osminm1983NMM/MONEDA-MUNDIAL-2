-- Composite synthetic fixture; source pins recorded in manifest; no hosted use.
\set ON_ERROR_STOP on
DO $$ BEGIN IF current_database()<>'mwd_joint_session_fixture' OR (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database()) IS DISTINCT FROM 'MWD_DISPOSABLE_ALL_SECURITY_20261130' THEN RAISE EXCEPTION 'wrong database'; END IF; END $$;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;
CREATE SCHEMA auth;
CREATE SCHEMA mwd_pickup_private;
CREATE SCHEMA mwd_swap_private;
CREATE SCHEMA mwd_finance_private;
CREATE SCHEMA extensions;
CREATE SCHEMA mwd_agents_private;
CREATE SCHEMA mwd_partners_private;
CREATE EXTENSION pgcrypto WITH SCHEMA extensions;
CREATE TABLE auth.users(id uuid PRIMARY KEY,is_anonymous boolean NOT NULL DEFAULT false,deleted_at timestamptz,banned_until timestamptz);
CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid REFERENCES auth.users(id),not_after timestamptz);
CREATE TABLE public.mwd_wallets(user_id uuid PRIMARY KEY,account_code text);
CREATE TABLE mwd_swap_private.demo_quotes(id uuid PRIMARY KEY,user_id uuid,status text,expires_at timestamptz,from_asset text,to_asset text,amount_in_micro bigint,amount_out_micro bigint,fee_out_micro bigint);
CREATE TABLE mwd_swap_private.demo_conversions(id uuid PRIMARY KEY,quote_id uuid,user_id uuid,from_asset text,to_asset text,amount_in_micro bigint,amount_out_micro bigint,fee_out_micro bigint,stable_per_coin numeric,settled_at timestamptz);
CREATE TABLE mwd_swap_private.demo_balances(user_id uuid,asset_code text,balance_micro bigint,PRIMARY KEY(user_id,asset_code));
CREATE TABLE mwd_pickup_private.demo_orders(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),sender_user_id uuid NOT NULL,client_request_id uuid NOT NULL,destination_country text,amount_cents bigint,pickup_code_sha256 text,expires_at timestamptz,created_at timestamptz DEFAULT clock_timestamp(),processed_at timestamptz,currency_code text DEFAULT 'MWD',status text DEFAULT 'pending',UNIQUE(sender_user_id,client_request_id));
CREATE TABLE mwd_pickup_private.demo_order_events(order_id uuid,event_kind text,actor_id uuid);
CREATE TABLE public.mwd_admin_roles(user_id uuid,role text);
CREATE TABLE public.mwd_merchants(owner_user_id uuid,business_name text);
CREATE TABLE mwd_partners_private.partners(id uuid PRIMARY KEY,legal_name text,country_code text NOT NULL,review_status text NOT NULL,updated_by uuid,updated_at timestamptz);
CREATE TABLE mwd_agents_private.demo_assignments(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL REFERENCES auth.users,partner_id uuid NOT NULL REFERENCES mwd_partners_private.partners,status text NOT NULL,expires_at timestamptz NOT NULL,created_by uuid,updated_by uuid,updated_at timestamptz,UNIQUE(user_id,partner_id));
CREATE TABLE mwd_finance_private.world_country_catalog(country_code text,country_name_es text,regulatory_status text);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('fixture.user_id',true),'')::uuid $$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('fixture.jwt',true),'')::jsonb,'{}'::jsonb) $$;
CREATE FUNCTION mwd_swap_private.ensure_demo_balances(u uuid) RETURNS void LANGUAGE sql AS $$ INSERT INTO mwd_swap_private.demo_balances VALUES (u,'COIN',1000000),(u,'STABLE',1000000) ON CONFLICT DO NOTHING $$;
GRANT USAGE ON SCHEMA auth TO authenticated;
CREATE TABLE public.mwd_payment_requests(id uuid PRIMARY KEY,merchant_user_id uuid NOT NULL,status text NOT NULL,amount_cents bigint,currency_code text,description text);
CREATE TABLE public.mwd_operations(id uuid PRIMARY KEY,actor_id uuid,request_id uuid,kind text,source_user_id uuid,destination_user_id uuid,amount_cents bigint,created_at timestamptz DEFAULT now());
CREATE TABLE mwd_finance_private.demo_fee_routes(origin_country text,destination_country text,simulator_enabled boolean,real_payments_enabled boolean,country_name text,payout_currency text,min_fee_cents bigint,fee_bps integer,provider_cost_cents bigint,card_extra_cost_cents bigint);
ALTER TABLE public.mwd_wallets ADD COLUMN balance_cents bigint NOT NULL DEFAULT 1000;
ALTER TABLE public.mwd_merchants ADD COLUMN country_code text, ADD COLUMN created_at timestamptz DEFAULT now();
ALTER TABLE public.mwd_merchants ADD PRIMARY KEY(owner_user_id);
ALTER TABLE public.mwd_payment_requests ALTER COLUMN id SET DEFAULT gen_random_uuid(), ADD COLUMN created_at timestamptz DEFAULT now();
CREATE TABLE public.mwd_profiles(user_id uuid PRIMARY KEY,display_name text);
ALTER TABLE public.mwd_admin_roles ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.mwd_admin_roles TO authenticated;
ALTER TABLE public.mwd_merchants ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.mwd_merchants TO authenticated;
ALTER TABLE public.mwd_operations ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.mwd_operations TO authenticated;
ALTER TABLE public.mwd_payment_requests ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.mwd_payment_requests TO authenticated;
ALTER TABLE public.mwd_profiles ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.mwd_profiles TO authenticated;
ALTER TABLE public.mwd_wallets ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.mwd_wallets TO authenticated;
GRANT INSERT ON public.mwd_merchants,public.mwd_payment_requests TO authenticated;
GRANT UPDATE(business_name,country_code) ON public.mwd_merchants TO authenticated;
GRANT UPDATE(display_name) ON public.mwd_profiles TO authenticated;
CREATE POLICY mwd_admin_roles_read_own ON public.mwd_admin_roles FOR SELECT TO authenticated USING ((SELECT auth.uid())=user_id);
CREATE POLICY mwd_merchants_select_own ON public.mwd_merchants FOR SELECT TO authenticated USING ((SELECT auth.uid())=owner_user_id);
CREATE POLICY mwd_merchants_insert_own ON public.mwd_merchants FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid())=owner_user_id);
CREATE POLICY mwd_merchants_update_own ON public.mwd_merchants FOR UPDATE TO authenticated USING ((SELECT auth.uid())=owner_user_id) WITH CHECK ((SELECT auth.uid())=owner_user_id);
CREATE POLICY mwd_operations_read_participant ON public.mwd_operations FOR SELECT TO authenticated USING ((SELECT auth.uid())=source_user_id OR (SELECT auth.uid())=destination_user_id);
CREATE POLICY mwd_payment_requests_select_merchant ON public.mwd_payment_requests FOR SELECT TO authenticated USING ((SELECT auth.uid())=merchant_user_id);
CREATE POLICY mwd_payment_requests_insert_merchant ON public.mwd_payment_requests FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid())=merchant_user_id AND status='pending');
CREATE POLICY mwd_profiles_read_own ON public.mwd_profiles FOR SELECT TO authenticated USING ((SELECT auth.uid())=user_id);
CREATE POLICY mwd_profiles_update_own ON public.mwd_profiles FOR UPDATE TO authenticated USING ((SELECT auth.uid())=user_id) WITH CHECK ((SELECT auth.uid())=user_id);
CREATE POLICY mwd_wallets_read_own ON public.mwd_wallets FOR SELECT TO authenticated USING ((SELECT auth.uid())=user_id);
CREATE SCHEMA mwd_remittance_demo_private;
CREATE TABLE mwd_partners_private.locations(id uuid PRIMARY KEY,partner_id uuid NOT NULL REFERENCES mwd_partners_private.partners,review_status text NOT NULL,currency_code text NOT NULL);
CREATE TABLE mwd_agents_private.demo_assignment_audit(assignment_id uuid REFERENCES mwd_agents_private.demo_assignments,actor_id uuid,previous_status text,new_status text,reason text);
CREATE TABLE mwd_remittance_demo_private.orders(id uuid PRIMARY KEY,status text NOT NULL,destination_country text NOT NULL);
CREATE TABLE mwd_remittance_demo_private.payout_assignments(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),order_id uuid UNIQUE REFERENCES mwd_remittance_demo_private.orders,partner_id uuid REFERENCES mwd_partners_private.partners,location_id uuid REFERENCES mwd_partners_private.locations,currency_code text,created_by uuid,assignment_request_id uuid UNIQUE,status text NOT NULL DEFAULT 'planned');
CREATE TABLE mwd_remittance_demo_private.payout_events(assignment_id uuid REFERENCES mwd_remittance_demo_private.payout_assignments,actor_id uuid,request_id uuid,event_type text);
CREATE TABLE mwd_remittance_demo_private.pickup_code_samples(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),assignment_id uuid UNIQUE REFERENCES mwd_remittance_demo_private.payout_assignments,token_sha256 text UNIQUE NOT NULL,issue_request_id uuid UNIQUE NOT NULL,created_by uuid NOT NULL,expires_at timestamptz NOT NULL,status text NOT NULL DEFAULT 'active',failed_attempts int NOT NULL DEFAULT 0 CHECK(failed_attempts BETWEEN 0 AND 5),closed_at timestamptz,identity_check_simulated_at timestamptz,identity_check_request_id uuid UNIQUE,consume_request_id uuid UNIQUE);
CREATE TABLE mwd_remittance_demo_private.pickup_code_events(sample_id uuid REFERENCES mwd_remittance_demo_private.pickup_code_samples,actor_id uuid,action text);
CREATE TABLE mwd_remittance_demo_private.pickup_code_attempts(sample_id uuid REFERENCES mwd_remittance_demo_private.pickup_code_samples,request_id uuid,result jsonb,request_fingerprint text,UNIQUE(sample_id,request_id));
-- PROPOSAL ONLY: session guard for new DEMO reservation RPCs.
-- Supabase Auth validates JWT signature before PostgREST invocation.
-- This additional check rejects a missing, expired or deleted session row.
BEGIN;
CREATE FUNCTION mwd_pickup_private.has_live_reservation_session_v1()
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE u uuid:=auth.uid(); j jsonb:=auth.jwt(); sid text;
BEGIN
 IF u IS NULL OR j->>'role' IS DISTINCT FROM 'authenticated'
 OR j->>'is_anonymous' IS DISTINCT FROM 'false' THEN RETURN false; END IF;
 sid:=j->>'session_id';
 IF sid IS NULL OR sid !~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' THEN RETURN false; END IF;
 RETURN EXISTS(SELECT 1 FROM auth.sessions s JOIN auth.users a ON a.id=s.user_id
 WHERE s.id=sid::uuid AND s.user_id=u AND (s.not_after IS NULL OR s.not_after>statement_timestamp())
 AND a.is_anonymous IS FALSE AND a.deleted_at IS NULL AND (a.banned_until IS NULL OR a.banned_until<=statement_timestamp()));
END $fn$;
REVOKE ALL ON FUNCTION mwd_pickup_private.has_live_reservation_session_v1() FROM PUBLIC, anon, authenticated;
COMMIT;
-- Must be called inside each privileged reservation RPC before any reads or writes.
-- This guard alone does not change any existing endpoint.
-- Real logout/revocation, JWT verification, configured timeout and concurrent
-- revocation during an already-running transaction require hosted integration tests.

-- Fixture-only owner guard: same shared session condition and role predicate.
CREATE FUNCTION mwd_partners_private.assert_owner() RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid();
BEGIN
 IF u IS NULL OR NOT mwd_pickup_private.has_live_reservation_session_v1() OR NOT EXISTS(SELECT 1 FROM public.mwd_admin_roles WHERE user_id=u AND role='owner') THEN RAISE EXCEPTION 'owner required' USING ERRCODE='42501'; END IF;
 RETURN u;
END $$;
CREATE FUNCTION mwd_remittance_demo_private.assert_owner() RETURNS uuid LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$ SELECT mwd_partners_private.assert_owner() $$;
REVOKE ALL ON FUNCTION mwd_partners_private.assert_owner(),mwd_remittance_demo_private.assert_owner() FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.mwd_cancel_payment_request_demo(p_payment_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_actor uuid := auth.uid(); v_status text;
begin
 if v_actor is null then raise exception 'Debes iniciar sesion'; end if;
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
CREATE OR REPLACE FUNCTION public.mwd_conversion_reconcile_demo(p_quote_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user uuid := auth.uid();
  v_quote mwd_swap_private.demo_quotes%rowtype;
  v_conversion mwd_swap_private.demo_conversions%rowtype;
  v_state text;
begin
  if v_user is null then
    raise exception 'Sesión requerida' using errcode='42501';
  end if;
  if p_quote_id is null then
    raise exception 'Referencia inválida' using errcode='22023';
  end if;

  -- Impide inspeccionar transacciones ajenas y observa los commits de confirmación.
  select * into v_quote
    from mwd_swap_private.demo_quotes
    where id=p_quote_id and user_id=v_user
    for update;
  if not found then
    raise exception 'Referencia no disponible' using errcode='22023';
  end if;

  if v_quote.status='executed' then
    select * into v_conversion
      from mwd_swap_private.demo_conversions
      where quote_id=p_quote_id and user_id=v_user;
    if not found then
      raise exception 'Conciliación pendiente de revisión' using errcode='55000';
    end if;
    v_state:='executed';
  elsif v_quote.status='quoted' and v_quote.expires_at<=clock_timestamp() then
    -- Una cotización no ejecutada y ya vencida no puede ser confirmada después.
    v_state:='expired';
  elsif v_quote.status='quoted' then
    v_state:='quoted';
  else
    raise exception 'Estado desconocido' using errcode='55000';
  end if;

  return jsonb_build_object(
    'mode','sandbox_only','realPaymentsEnabled',false,
    'status',v_state,'quoteId',v_quote.id,
    'fromAsset',v_quote.from_asset,'toAsset',v_quote.to_asset,
    'amountInMicro',v_quote.amount_in_micro,
    'amountOutMicro',v_quote.amount_out_micro,
    'feeOutMicro',v_quote.fee_out_micro,
    'conversionId',case when v_state='executed' then v_conversion.id else null end
  );
end;
$function$;
CREATE OR REPLACE FUNCTION public.mwd_conversion_wallet_demo()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user uuid := auth.uid();
  v_coin bigint;
  v_stable bigint;
  v_history jsonb;
begin
  if v_user is null then raise exception 'Inicia sesión' using errcode='42501'; end if;
  perform mwd_swap_private.ensure_demo_balances(v_user);
  select balance_micro into v_coin from mwd_swap_private.demo_balances
  where user_id=v_user and asset_code='COIN';
  select balance_micro into v_stable from mwd_swap_private.demo_balances
  where user_id=v_user and asset_code='STABLE';
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',h.id,'fromAsset',h.from_asset,'toAsset',h.to_asset,
    'amountInMicro',h.amount_in_micro,'amountOutMicro',h.amount_out_micro,
    'feeOutMicro',h.fee_out_micro,'priceSnapshot',h.stable_per_coin,
    'settledAt',h.settled_at) order by h.settled_at desc),'[]'::jsonb)
    into v_history
  from (select * from mwd_swap_private.demo_conversions
       where user_id=v_user order by settled_at desc limit 20) h;
  return jsonb_build_object('mode','sandbox_only','realPaymentsEnabled',false,
    'marketRateConnected',false,'stableBackedByReserves',false,
    'coinMicro',v_coin,'stableMicro',v_stable,'history',v_history);
end; $function$;
CREATE OR REPLACE FUNCTION public.mwd_operation_status_demo(p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_actor uuid := auth.uid();
  v_op public.mwd_operations%rowtype;
  v_code text;
begin
  if v_actor is null then
    raise exception 'Se requiere una sesión autenticada' using errcode='42501';
  end if;
  if p_request_id is null then
    raise exception 'Referencia inválida' using errcode='22023';
  end if;
  select * into v_op from public.mwd_operations
   where actor_id=v_actor and request_id=p_request_id;
  if not found then
    return jsonb_build_object('mode','sandbox_only','realPaymentsEnabled',false,
      'status','unconfirmed','requestId',p_request_id);
  end if;
  if v_op.kind not in ('transfer','contribution') or
     v_op.source_user_id is distinct from v_actor then
    raise exception 'Registro requiere revisión' using errcode='55000';
  end if;
  if v_op.kind='transfer' then
    select account_code into v_code from public.mwd_wallets
     where user_id=v_op.destination_user_id;
    if v_code is null then
      raise exception 'Destino no verificable' using errcode='55000';
    end if;
  end if;
  return jsonb_build_object(
    'mode','sandbox_only','realPaymentsEnabled',false,
    'status','processed','requestId',p_request_id,
    'operationId',v_op.id,'kind',v_op.kind,'amountCents',v_op.amount_cents,
    'recipientCode',v_code,'createdAt',v_op.created_at
  );
end;
$function$;
CREATE OR REPLACE FUNCTION public.mwd_pending_recipient_check_demo(p_request_id uuid, p_recipient_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ declare v_actor uuid := auth.uid(); v_operation public.mwd_operations%rowtype; v_exists boolean; begin if v_actor is null then raise exception 'Se requiere sesion autenticada' using errcode='42501'; end if; if p_request_id is null or p_recipient_code is null or p_recipient_code !~ '^MWD-[A-F0-9]{16}$' then raise exception 'Referencia invalida' using errcode='22023'; end if; select * into v_operation from public.mwd_operations where actor_id=v_actor and request_id=p_request_id; if found then return jsonb_build_object('status','processed','operationId',v_operation.id); end if; select exists(select 1 from public.mwd_wallets where account_code=p_recipient_code) into v_exists; if not v_exists then return jsonb_build_object('status','invalid_recipient'); end if; return jsonb_build_object('status','unconfirmed'); end $function$;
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
CREATE OR REPLACE FUNCTION public.mwd_agent_my_scope_demo()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_actor uuid:=auth.uid(); v_scopes jsonb;
begin
 if v_actor is null then raise exception 'Inicia sesión' using errcode='42501'; end if;
 select coalesce(jsonb_agg(jsonb_build_object(
  'partnerName',p.legal_name,'country',p.country_code,
  'expiresAt',a.expires_at,'readOnly',true,
  'canViewOrders',false,'canSimulatePickup',false
 ) order by p.country_code,p.legal_name),'[]'::jsonb) into v_scopes
 from mwd_agents_private.demo_assignments a
 join mwd_partners_private.partners p on p.id=a.partner_id
 where a.user_id=v_actor and a.status='active'
   and a.expires_at>clock_timestamp() and p.review_status<>'archived';
 return jsonb_build_object('mode','demo_only','scopes',v_scopes,
  'realPaymentsEnabled',false,'canPayCash',false);
end; $function$;
CREATE OR REPLACE FUNCTION public.mwd_get_payment_request_demo(p_payment_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ DECLARE v_request public.mwd_payment_requests%rowtype; v_name text; v_actor uuid := auth.uid(); BEGIN IF v_actor IS NULL THEN RAISE EXCEPTION 'Debes iniciar sesion'; END IF; IF p_payment_id IS NULL THEN RAISE EXCEPTION 'Solicitud invalida'; END IF; SELECT * INTO v_request FROM public.mwd_payment_requests WHERE id=p_payment_id AND (status='pending' OR merchant_user_id=v_actor); IF NOT FOUND THEN RAISE EXCEPTION 'Solicitud no disponible'; END IF; SELECT business_name INTO v_name FROM public.mwd_merchants WHERE owner_user_id=v_request.merchant_user_id; RETURN jsonb_build_object('id',v_request.id,'business_name',v_name,'amount_cents',v_request.amount_cents,'currency_code',v_request.currency_code,'status',v_request.status,'description',v_request.description); END $function$;
CREATE OR REPLACE FUNCTION public.mwd_history_demo()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case when auth.uid() is null then
    '[]'::jsonb
  else coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'id', h.id,
    'kind', h.kind,
    'source_user_id', h.source_user_id,
    'destination_user_id', h.destination_user_id,
    'amount_cents', h.amount_cents,
    'created_at', h.created_at,
    'is_merchant_payment', h.is_merchant_payment
  ) order by h.created_at desc), '[]'::jsonb)
  end
  from (
    select o.id, o.kind, o.source_user_id, o.destination_user_id, o.amount_cents, o.created_at,
      exists (
        select 1 from public.mwd_payment_requests p
        where p.id = o.request_id
          and p.merchant_user_id = o.destination_user_id
          and p.amount_cents = o.amount_cents
          and p.status = 'paid'
      ) as is_merchant_payment
    from public.mwd_operations o
    where auth.uid() is not null
      and (o.source_user_id = auth.uid() or o.destination_user_id = auth.uid())
    order by o.created_at desc
    limit 50
  ) h
$function$;
CREATE OR REPLACE FUNCTION public.mwd_quote_international_demo(p_destination_country text, p_amount_cents bigint, p_method text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_actor uuid := auth.uid();
  v_route mwd_finance_private.demo_fee_routes%rowtype;
  v_fee bigint;
  v_cost bigint;
  v_is_owner boolean;
  v_quote jsonb;
begin
  if v_actor is null then
    raise exception 'Inicia sesión para consultar la simulación'
      using errcode = '42501';
  end if;
  if p_destination_country is null or
     p_destination_country !~ '^[A-Z]{2}$'
     or p_amount_cents is null or p_amount_cents < 100 or p_amount_cents > 10000000
     or p_method not in ('bank','card') or p_method is null then
    raise exception 'Parámetros de simulación inválidos'
      using errcode = '22023';
  end if;

  select * into v_route from mwd_finance_private.demo_fee_routes
    where origin_country = 'US'
      and destination_country = p_destination_country
      and simulator_enabled is true;
  if not found then
    raise exception 'Ruta de simulación no disponible'
      using errcode = '22023';
  end if;

  v_fee := greatest(v_route.min_fee_cents,
    ceil(p_amount_cents::numeric * v_route.fee_bps::numeric / 10000)::bigint);
  v_cost := v_route.provider_cost_cents +
    case when p_method = 'card' then v_route.card_extra_cost_cents else 0 end;

  v_quote := pg_catalog.jsonb_build_object(
    'status', 'simulation_only',
    'origin', 'US',
    'destination', v_route.destination_country,
    'country', v_route.country_name,
    'sourceCurrency', 'USD',
    'destinationCurrency', v_route.payout_currency,
    'method', p_method,
    'amountCents', p_amount_cents,
    'feeCents', v_fee,
    'totalPayCents', p_amount_cents + v_fee,
    'receiverAmountCents',
      case when v_route.payout_currency = 'USD' then p_amount_cents else null end,
    'fxRate', case when v_route.payout_currency = 'USD' then 1 else null end,
    'realPaymentsEnabled', false
  );

  select exists (
    select 1 from public.mwd_admin_roles
    where user_id = v_actor and role = 'owner'
  ) into v_is_owner;
  if v_is_owner then
    v_quote := v_quote || pg_catalog.jsonb_build_object(
      'costEstimateCents', v_cost,
      'illustrativeMarginCents', v_fee - v_cost
    );
  end if;
  return v_quote;
end
$function$;
CREATE OR REPLACE FUNCTION public.mwd_world_countries_demo()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_actor uuid:=auth.uid();
declare v_countries jsonb;
begin
  if v_actor is null then
    raise exception 'Es necesario iniciar sesión para consultar países'
      using errcode='42501';
  end if;
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'code', c.country_code,
    'name', c.country_name_es,
    'status', c.regulatory_status,
    'demoAvailable', exists(
      select 1 from mwd_finance_private.demo_fee_routes r
       where r.origin_country='US' and r.destination_country=c.country_code
         and r.simulator_enabled is true
    ),
    'realPaymentsEnabled',false
  ) order by c.country_name_es), '[]'::jsonb) into v_countries
  from mwd_finance_private.world_country_catalog c;
  return v_countries;
end $function$;
REVOKE ALL ON FUNCTION public.mwd_cancel_payment_request_demo(uuid),public.mwd_conversion_reconcile_demo(uuid),public.mwd_conversion_wallet_demo(),public.mwd_operation_status_demo(uuid),public.mwd_pending_recipient_check_demo(uuid,text),public.mwd_pickup_cancel_demo(uuid),public.mwd_pickup_create_demo(text,bigint,uuid),public.mwd_pickup_my_orders_demo(),public.mwd_agent_my_scope_demo(),public.mwd_get_payment_request_demo(uuid),public.mwd_history_demo(),public.mwd_quote_international_demo(text,bigint,text),public.mwd_world_countries_demo() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.mwd_cancel_payment_request_demo(uuid),public.mwd_conversion_reconcile_demo(uuid),public.mwd_conversion_wallet_demo(),public.mwd_operation_status_demo(uuid),public.mwd_pending_recipient_check_demo(uuid,text),public.mwd_pickup_cancel_demo(uuid),public.mwd_pickup_create_demo(text,bigint,uuid),public.mwd_pickup_my_orders_demo(),public.mwd_agent_my_scope_demo(),public.mwd_get_payment_request_demo(uuid),public.mwd_history_demo(),public.mwd_quote_international_demo(text,bigint,text),public.mwd_world_countries_demo() TO authenticated;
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
 if v_sample.status='active' and now()>=v_sample.expires_at then
    update mwd_remittance_demo_private.pickup_code_samples
    set status='expired',closed_at=now() where id=v_sample.id;
    insert into mwd_remittance_demo_private.pickup_code_events(sample_id,actor_id,action)
    values(v_sample.id,v_actor,'expired');
    return jsonb_build_object('status','expired','accepted',false,
     'real_payments_enabled',false,'redeemable',false);
 end if;
 if v_sample.status<>'active' then
    raise exception 'No se puede cancelar un código cerrado' using errcode='22023'; end if;
 update mwd_remittance_demo_private.pickup_code_samples
 set status='cancelled',closed_at=now() where id=v_sample.id;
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
   p_request_id,v_actor,now()+interval '30 minutes')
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
 then return jsonb_build_object('status',case when v_sample.status='active' and now()>=v_sample.expires_at then 'expired' else v_sample.status end,'already_processed',true,
    'identity_real_verified',false,'identity_check_simulated',true,
    'real_payments_enabled',false,'redeemable',false); end if;
 if v_sample.status<>'active' or now()>=v_sample.expires_at then
   raise exception 'Código ficticio vencido o bloqueado' using errcode='22023'; end if;
 if v_sample.identity_check_simulated_at is not null then
   raise exception 'La comprobación ficticia ya se realizó' using errcode='22023'; end if;
 update mwd_remittance_demo_private.pickup_code_samples
 set identity_check_simulated_at=now(),identity_check_request_id=p_request_id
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
 if now()>=v_sample.expires_at then
   update mwd_remittance_demo_private.pickup_code_samples
   set status='expired',closed_at=now() where id=v_sample.id;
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
       closed_at=case when v_new_status='locked' then now() else null end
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
 set status='consumed',consume_request_id=p_request_id,closed_at=now()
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
REVOKE ALL ON FUNCTION public.mwd_owner_cancel_pickup_code_demo(uuid) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.mwd_owner_cancel_pickup_code_demo(uuid) TO authenticated,service_role;
REVOKE ALL ON FUNCTION public.mwd_owner_issue_pickup_code_demo(uuid,uuid) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.mwd_owner_issue_pickup_code_demo(uuid,uuid) TO authenticated,service_role;
REVOKE ALL ON FUNCTION public.mwd_owner_mock_beneficiary_check_demo(uuid,uuid) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.mwd_owner_mock_beneficiary_check_demo(uuid,uuid) TO authenticated,service_role;
REVOKE ALL ON FUNCTION public.mwd_owner_try_pickup_code_demo(uuid,text,uuid) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.mwd_owner_try_pickup_code_demo(uuid,text,uuid) TO authenticated,service_role;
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
 if not exists(select 1 from mwd_partners_private.partners p
   where p.id=p_partner_id and p.review_status<>'archived') then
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
 where id=p_partner_id;
 if not found or v_partner.review_status<>'documented'
    or v_partner.country_code<>v_order.destination_country then
   raise exception 'El candidato no corresponde al destino o requiere revisión documental'
     using errcode='22023';
 end if;
 select * into v_location from mwd_partners_private.locations
 where id=p_location_id;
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
  if not (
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
REVOKE ALL ON FUNCTION public.mwd_owner_agent_access_demo(uuid,uuid,text,text,integer) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.mwd_owner_agent_access_demo(uuid,uuid,text,text,integer) TO authenticated,service_role;
REVOKE ALL ON FUNCTION public.mwd_owner_assign_payout_design_demo(uuid,uuid,uuid,uuid) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.mwd_owner_assign_payout_design_demo(uuid,uuid,uuid,uuid) TO authenticated,service_role;
REVOKE ALL ON FUNCTION public.mwd_owner_partner_set_status_demo(uuid,text) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.mwd_owner_partner_set_status_demo(uuid,text) TO authenticated,service_role;

SELECT set_config('mwd.disposable_fixture','joint-session-20261130',false);
BEGIN;
-- Isolated fixture only; caller owns transaction. No hosted migration.
DO $$ BEGIN IF current_database()<>'mwd_joint_session_fixture' OR current_setting('mwd.disposable_fixture',true) IS DISTINCT FROM 'joint-session-20261130' THEN RAISE EXCEPTION 'DISPOSABLE_FIXTURE_REQUIRED'; END IF; END $$;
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
CREATE OR REPLACE FUNCTION public.mwd_conversion_reconcile_demo(p_quote_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user uuid := auth.uid();
  v_quote mwd_swap_private.demo_quotes%rowtype;
  v_conversion mwd_swap_private.demo_conversions%rowtype;
  v_state text;
begin
  if v_user is null or not mwd_pickup_private.has_live_reservation_session_v1() then
    raise exception 'Sesión requerida' using errcode='42501';
  end if;
  if p_quote_id is null then
    raise exception 'Referencia inválida' using errcode='22023';
  end if;

  -- Impide inspeccionar transacciones ajenas y observa los commits de confirmación.
  select * into v_quote
    from mwd_swap_private.demo_quotes
    where id=p_quote_id and user_id=v_user
    for update;
  if not found then
    raise exception 'Referencia no disponible' using errcode='22023';
  end if;

  if v_quote.status='executed' then
    select * into v_conversion
      from mwd_swap_private.demo_conversions
      where quote_id=p_quote_id and user_id=v_user;
    if not found then
      raise exception 'Conciliación pendiente de revisión' using errcode='55000';
    end if;
    v_state:='executed';
  elsif v_quote.status='quoted' and v_quote.expires_at<=clock_timestamp() then
    -- Una cotización no ejecutada y ya vencida no puede ser confirmada después.
    v_state:='expired';
  elsif v_quote.status='quoted' then
    v_state:='quoted';
  else
    raise exception 'Estado desconocido' using errcode='55000';
  end if;

  return jsonb_build_object(
    'mode','sandbox_only','realPaymentsEnabled',false,
    'status',v_state,'quoteId',v_quote.id,
    'fromAsset',v_quote.from_asset,'toAsset',v_quote.to_asset,
    'amountInMicro',v_quote.amount_in_micro,
    'amountOutMicro',v_quote.amount_out_micro,
    'feeOutMicro',v_quote.fee_out_micro,
    'conversionId',case when v_state='executed' then v_conversion.id else null end
  );
end;
$function$;
CREATE OR REPLACE FUNCTION public.mwd_conversion_wallet_demo()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user uuid := auth.uid();
  v_coin bigint;
  v_stable bigint;
  v_history jsonb;
begin
  if v_user is null or not mwd_pickup_private.has_live_reservation_session_v1() then raise exception 'Inicia sesión' using errcode='42501'; end if;
  perform mwd_swap_private.ensure_demo_balances(v_user);
  select balance_micro into v_coin from mwd_swap_private.demo_balances
  where user_id=v_user and asset_code='COIN';
  select balance_micro into v_stable from mwd_swap_private.demo_balances
  where user_id=v_user and asset_code='STABLE';
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',h.id,'fromAsset',h.from_asset,'toAsset',h.to_asset,
    'amountInMicro',h.amount_in_micro,'amountOutMicro',h.amount_out_micro,
    'feeOutMicro',h.fee_out_micro,'priceSnapshot',h.stable_per_coin,
    'settledAt',h.settled_at) order by h.settled_at desc),'[]'::jsonb)
    into v_history
  from (select * from mwd_swap_private.demo_conversions
       where user_id=v_user order by settled_at desc limit 20) h;
  return jsonb_build_object('mode','sandbox_only','realPaymentsEnabled',false,
    'marketRateConnected',false,'stableBackedByReserves',false,
    'coinMicro',v_coin,'stableMicro',v_stable,'history',v_history);
end; $function$;
CREATE OR REPLACE FUNCTION public.mwd_operation_status_demo(p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_actor uuid := auth.uid();
  v_op public.mwd_operations%rowtype;
  v_code text;
begin
  if v_actor is null or not mwd_pickup_private.has_live_reservation_session_v1() then
    raise exception 'Se requiere una sesión autenticada' using errcode='42501';
  end if;
  if p_request_id is null then
    raise exception 'Referencia inválida' using errcode='22023';
  end if;
  select * into v_op from public.mwd_operations
   where actor_id=v_actor and request_id=p_request_id;
  if not found then
    return jsonb_build_object('mode','sandbox_only','realPaymentsEnabled',false,
      'status','unconfirmed','requestId',p_request_id);
  end if;
  if v_op.kind not in ('transfer','contribution') or
     v_op.source_user_id is distinct from v_actor then
    raise exception 'Registro requiere revisión' using errcode='55000';
  end if;
  if v_op.kind='transfer' then
    select account_code into v_code from public.mwd_wallets
     where user_id=v_op.destination_user_id;
    if v_code is null then
      raise exception 'Destino no verificable' using errcode='55000';
    end if;
  end if;
  return jsonb_build_object(
    'mode','sandbox_only','realPaymentsEnabled',false,
    'status','processed','requestId',p_request_id,
    'operationId',v_op.id,'kind',v_op.kind,'amountCents',v_op.amount_cents,
    'recipientCode',v_code,'createdAt',v_op.created_at
  );
end;
$function$;
CREATE OR REPLACE FUNCTION public.mwd_pending_recipient_check_demo(p_request_id uuid, p_recipient_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ declare v_actor uuid := auth.uid(); v_operation public.mwd_operations%rowtype; v_exists boolean; begin if v_actor is null or not mwd_pickup_private.has_live_reservation_session_v1() then raise exception 'Se requiere sesion autenticada' using errcode='42501'; end if; if p_request_id is null or p_recipient_code is null or p_recipient_code !~ '^MWD-[A-F0-9]{16}$' then raise exception 'Referencia invalida' using errcode='22023'; end if; select * into v_operation from public.mwd_operations where actor_id=v_actor and request_id=p_request_id; if found then return jsonb_build_object('status','processed','operationId',v_operation.id); end if; select exists(select 1 from public.mwd_wallets where account_code=p_recipient_code) into v_exists; if not v_exists then return jsonb_build_object('status','invalid_recipient'); end if; return jsonb_build_object('status','unconfirmed'); end $function$;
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
CREATE OR REPLACE FUNCTION public.mwd_agent_my_scope_demo()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_actor uuid:=auth.uid(); v_scopes jsonb;
begin
 IF v_actor IS NULL OR NOT mwd_pickup_private.has_live_reservation_session_v1() THEN raise exception 'Inicia sesión' using errcode='42501'; end if;
 select coalesce(jsonb_agg(jsonb_build_object(
  'partnerName',p.legal_name,'country',p.country_code,
  'expiresAt',a.expires_at,'readOnly',true,
  'canViewOrders',false,'canSimulatePickup',false
 ) order by p.country_code,p.legal_name),'[]'::jsonb) into v_scopes
 from mwd_agents_private.demo_assignments a
 join mwd_partners_private.partners p on p.id=a.partner_id
 where a.user_id=v_actor and a.status='active'
   and a.expires_at>clock_timestamp() and p.review_status<>'archived';
 return jsonb_build_object('mode','demo_only','scopes',v_scopes,
  'realPaymentsEnabled',false,'canPayCash',false);
end; $function$;
CREATE OR REPLACE FUNCTION public.mwd_get_payment_request_demo(p_payment_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ DECLARE v_request public.mwd_payment_requests%rowtype; v_name text; v_actor uuid := auth.uid(); BEGIN IF v_actor IS NULL OR NOT mwd_pickup_private.has_live_reservation_session_v1() THEN RAISE EXCEPTION 'Debes iniciar sesion' USING ERRCODE='42501'; END IF; IF p_payment_id IS NULL THEN RAISE EXCEPTION 'Solicitud invalida'; END IF; SELECT * INTO v_request FROM public.mwd_payment_requests WHERE id=p_payment_id AND (status='pending' OR merchant_user_id=v_actor); IF NOT FOUND THEN RAISE EXCEPTION 'Solicitud no disponible'; END IF; SELECT business_name INTO v_name FROM public.mwd_merchants WHERE owner_user_id=v_request.merchant_user_id; RETURN jsonb_build_object('id',v_request.id,'business_name',v_name,'amount_cents',v_request.amount_cents,'currency_code',v_request.currency_code,'status',v_request.status,'description',v_request.description); END $function$;
CREATE OR REPLACE FUNCTION public.mwd_history_demo()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 IF auth.uid() IS NULL OR NOT mwd_pickup_private.has_live_reservation_session_v1() THEN RAISE EXCEPTION 'Inicia sesión' USING ERRCODE='42501'; END IF;
 RETURN (
select case when auth.uid() is null then
    '[]'::jsonb
  else coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'id', h.id,
    'kind', h.kind,
    'source_user_id', h.source_user_id,
    'destination_user_id', h.destination_user_id,
    'amount_cents', h.amount_cents,
    'created_at', h.created_at,
    'is_merchant_payment', h.is_merchant_payment
  ) order by h.created_at desc), '[]'::jsonb)
  end
  from (
    select o.id, o.kind, o.source_user_id, o.destination_user_id, o.amount_cents, o.created_at,
      exists (
        select 1 from public.mwd_payment_requests p
        where p.id = o.request_id
          and p.merchant_user_id = o.destination_user_id
          and p.amount_cents = o.amount_cents
          and p.status = 'paid'
      ) as is_merchant_payment
    from public.mwd_operations o
    where auth.uid() is not null
      and (o.source_user_id = auth.uid() or o.destination_user_id = auth.uid())
    order by o.created_at desc
    limit 50
  ) h
 );
END;
$function$;
CREATE OR REPLACE FUNCTION public.mwd_quote_international_demo(p_destination_country text, p_amount_cents bigint, p_method text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_actor uuid := auth.uid();
  v_route mwd_finance_private.demo_fee_routes%rowtype;
  v_fee bigint;
  v_cost bigint;
  v_is_owner boolean;
  v_quote jsonb;
begin
  IF v_actor IS NULL OR NOT mwd_pickup_private.has_live_reservation_session_v1() THEN
    raise exception 'Inicia sesión para consultar la simulación'
      using errcode = '42501';
  end if;
  if p_destination_country is null or
     p_destination_country !~ '^[A-Z]{2}$'
     or p_amount_cents is null or p_amount_cents < 100 or p_amount_cents > 10000000
     or p_method not in ('bank','card') or p_method is null then
    raise exception 'Parámetros de simulación inválidos'
      using errcode = '22023';
  end if;

  select * into v_route from mwd_finance_private.demo_fee_routes
    where origin_country = 'US'
      and destination_country = p_destination_country
      and simulator_enabled is true;
  if not found then
    raise exception 'Ruta de simulación no disponible'
      using errcode = '22023';
  end if;

  v_fee := greatest(v_route.min_fee_cents,
    ceil(p_amount_cents::numeric * v_route.fee_bps::numeric / 10000)::bigint);
  v_cost := v_route.provider_cost_cents +
    case when p_method = 'card' then v_route.card_extra_cost_cents else 0 end;

  v_quote := pg_catalog.jsonb_build_object(
    'status', 'simulation_only',
    'origin', 'US',
    'destination', v_route.destination_country,
    'country', v_route.country_name,
    'sourceCurrency', 'USD',
    'destinationCurrency', v_route.payout_currency,
    'method', p_method,
    'amountCents', p_amount_cents,
    'feeCents', v_fee,
    'totalPayCents', p_amount_cents + v_fee,
    'receiverAmountCents',
      case when v_route.payout_currency = 'USD' then p_amount_cents else null end,
    'fxRate', case when v_route.payout_currency = 'USD' then 1 else null end,
    'realPaymentsEnabled', false
  );

  select exists (
    select 1 from public.mwd_admin_roles
    where user_id = v_actor and role = 'owner'
  ) into v_is_owner;
  if v_is_owner then
    v_quote := v_quote || pg_catalog.jsonb_build_object(
      'costEstimateCents', v_cost,
      'illustrativeMarginCents', v_fee - v_cost
    );
  end if;
  return v_quote;
end
$function$;
CREATE OR REPLACE FUNCTION public.mwd_world_countries_demo()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_actor uuid:=auth.uid();
declare v_countries jsonb;
begin
  IF v_actor IS NULL OR NOT mwd_pickup_private.has_live_reservation_session_v1() THEN
    raise exception 'Es necesario iniciar sesión para consultar países'
      using errcode='42501';
  end if;
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'code', c.country_code,
    'name', c.country_name_es,
    'status', c.regulatory_status,
    'demoAvailable', exists(
      select 1 from mwd_finance_private.demo_fee_routes r
       where r.origin_country='US' and r.destination_country=c.country_code
         and r.simulator_enabled is true
    ),
    'realPaymentsEnabled',false
  ) order by c.country_name_es), '[]'::jsonb) into v_countries
  from mwd_finance_private.world_country_catalog c;
  return v_countries;
end $function$;
-- Isolated fixture only, transaction owned by caller.
DO $$ BEGIN IF current_database()<>'mwd_joint_session_fixture' OR current_setting('mwd.disposable_fixture',true) IS DISTINCT FROM 'joint-session-20261130' THEN RAISE EXCEPTION 'DISPOSABLE_FIXTURE_REQUIRED'; END IF; END $$;
GRANT EXECUTE ON FUNCTION mwd_pickup_private.has_live_reservation_session_v1() TO authenticated;
CREATE POLICY mwd_require_live_session ON public.mwd_admin_roles AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT mwd_pickup_private.has_live_reservation_session_v1())) WITH CHECK ((SELECT mwd_pickup_private.has_live_reservation_session_v1()));
CREATE POLICY mwd_require_live_session ON public.mwd_merchants AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT mwd_pickup_private.has_live_reservation_session_v1())) WITH CHECK ((SELECT mwd_pickup_private.has_live_reservation_session_v1()));
CREATE POLICY mwd_require_live_session ON public.mwd_operations AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT mwd_pickup_private.has_live_reservation_session_v1())) WITH CHECK ((SELECT mwd_pickup_private.has_live_reservation_session_v1()));
CREATE POLICY mwd_require_live_session ON public.mwd_payment_requests AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT mwd_pickup_private.has_live_reservation_session_v1())) WITH CHECK ((SELECT mwd_pickup_private.has_live_reservation_session_v1()));
CREATE POLICY mwd_require_live_session ON public.mwd_profiles AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT mwd_pickup_private.has_live_reservation_session_v1())) WITH CHECK ((SELECT mwd_pickup_private.has_live_reservation_session_v1()));
CREATE POLICY mwd_require_live_session ON public.mwd_wallets AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT mwd_pickup_private.has_live_reservation_session_v1())) WITH CHECK ((SELECT mwd_pickup_private.has_live_reservation_session_v1()));

COMMIT;
-- DEMO candidate for isolated PostgreSQL rehearsal ONLY. Not a hosted migration.
-- Source definitions from DEMO catalog on 2026-11-30; changes restricted to clock calls.
-- The fixture must be provisioned separately, with matching original functions and ACL.
-- Do not set the disposable marker on any shared or hosted database.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='20s';
DO $isolation$
BEGIN
 IF current_database()<>'mwd_joint_session_fixture'
 OR (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database())
    IS DISTINCT FROM 'MWD_DISPOSABLE_ALL_SECURITY_20261130'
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

-- Candidate for dedicated disposable PostgreSQL only. No hosted installation.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='20s';
DO $guard$
BEGIN
 IF current_database()<>'mwd_joint_session_fixture'
 OR (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database())
 IS DISTINCT FROM 'MWD_DISPOSABLE_ALL_SECURITY_20261130'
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

-- Cross-package delta only. No timing-race or prior full session-suite repetition.
DO $$ BEGIN
 IF (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname LIKE 'mwd_%' AND p.prosecdef AND NOT has_function_privilege('anon',p.oid,'EXECUTE') AND has_function_privilege('authenticated',p.oid,'EXECUTE'))<>20 THEN RAISE EXCEPTION 'expected 20 RPCs'; END IF;
 IF (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND policyname='mwd_require_live_session' AND permissive='RESTRICTIVE')<>6 THEN RAISE EXCEPTION 'expected six restrictive policies'; END IF;
END $$;
INSERT INTO auth.users(id) VALUES ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
INSERT INTO auth.sessions(id,user_id) VALUES ('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002');
INSERT INTO public.mwd_admin_roles VALUES ('00000000-0000-4000-8000-000000000001','owner');
INSERT INTO mwd_partners_private.partners(id,legal_name,country_code,review_status) VALUES ('20000000-0000-4000-8000-000000000001','Synthetic partner','HN','documented');
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000001',false);
SELECT set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000001"}',false);
SET ROLE authenticated;
DO $$ DECLARE j jsonb; BEGIN
 j:=public.mwd_owner_agent_access_demo('00000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','enable','synthetic integration',14);
 IF j->>'status' IS DISTINCT FROM 'active' OR j->>'canSimulatePickup' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'grant boundary'; END IF;
END $$;
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000002',false);
SELECT set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000002"}',false);
DO $$ DECLARE j jsonb; BEGIN
 j:=public.mwd_agent_my_scope_demo();
 IF jsonb_array_length(j->'scopes')<>1 OR j->'scopes'->0->>'canViewOrders' IS DISTINCT FROM 'false' OR j->>'canPayCash' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'cross-package agent scope'; END IF;
 BEGIN PERFORM public.mwd_owner_partner_set_status_demo('20000000-0000-4000-8000-000000000001','archived'); RAISE EXCEPTION 'nonowner accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
DELETE FROM auth.sessions WHERE id='10000000-0000-4000-8000-000000000002';
SET ROLE authenticated;
DO $$ BEGIN
 BEGIN PERFORM public.mwd_agent_my_scope_demo(); RAISE EXCEPTION 'revoked agent accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000001',false);
SELECT set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000001"}',false);
DO $$ BEGIN
 IF public.mwd_owner_partner_set_status_demo('20000000-0000-4000-8000-000000000001','archived')->>'review_status' IS DISTINCT FROM 'archived' THEN RAISE EXCEPTION 'owner A unavailable'; END IF;
END $$;
RESET ROLE;
INSERT INTO auth.sessions(id,user_id) VALUES ('10000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000002');
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000002',false);
SELECT set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000003"}',false);
SET ROLE authenticated;
DO $$ BEGIN IF jsonb_array_length(public.mwd_agent_my_scope_demo()->'scopes')<>0 THEN RAISE EXCEPTION 'archived partner visible after new login'; END IF; END $$;
RESET ROLE;
DELETE FROM auth.sessions WHERE id='10000000-0000-4000-8000-000000000001';
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000001',false);
SELECT set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000001"}',false);
SET ROLE authenticated;
DO $$ BEGIN
 BEGIN PERFORM public.mwd_owner_issue_pickup_code_demo(gen_random_uuid(),gen_random_uuid()); RAISE EXCEPTION 'revoked owner accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.mwd_owner_agent_access_demo('00000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','enable','synthetic integration',14); RAISE EXCEPTION 'revoked owner grant accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF (SELECT count(*) FROM public.mwd_admin_roles)<>0 THEN RAISE EXCEPTION 'revoked owner role exposed'; END IF;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF (SELECT count(*) FROM mwd_agents_private.demo_assignments)<>1 OR (SELECT count(*) FROM mwd_agents_private.demo_assignment_audit)<>1 OR (SELECT count(*) FROM mwd_remittance_demo_private.pickup_code_samples)<>0 THEN RAISE EXCEPTION 'unexpected mutation'; END IF;
END $$;
\echo PASS: 20 RPCs coexist, six policies, agent scope across grants/archive/relogin, revoked sessions and owner separation; synthetic fixture only.
