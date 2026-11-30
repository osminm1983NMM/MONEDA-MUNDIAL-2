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
