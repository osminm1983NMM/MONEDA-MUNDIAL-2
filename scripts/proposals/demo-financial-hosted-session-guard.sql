-- DEMO only: install tested financial session checks, preserving ACLs.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
DO $guard$ BEGIN
 IF current_database()<>'postgres' OR current_user<>'postgres'
 OR md5(pg_get_functiondef(to_regprocedure('public.mwd_contribute_demo(bigint,uuid)'))) IS DISTINCT FROM '1123346d51da61d9ae2626d9f2862370'
 OR md5(pg_get_functiondef(to_regprocedure('public.mwd_conversion_confirm_demo(uuid)'))) IS DISTINCT FROM '4a0590c6925874c60ef86237fe0f785a'
 OR md5(pg_get_functiondef(to_regprocedure('public.mwd_conversion_quote_demo(text,bigint,uuid)'))) IS DISTINCT FROM '1dd969fb3c2aad12ce6084d80d1f86a8'
 OR md5(pg_get_functiondef(to_regprocedure('public.mwd_pay_merchant_demo(uuid)'))) IS DISTINCT FROM '9e446c67f929b201a4116f3a7966eb7a'
 OR md5(pg_get_functiondef(to_regprocedure('public.mwd_transfer_demo(text,bigint,uuid)'))) IS DISTINCT FROM 'ad68318bf22aab23ec6c15277b160ce5'
 OR to_regprocedure('mwd_pickup_private.has_live_reservation_session_v1()') IS NULL
 THEN RAISE EXCEPTION 'FINANCIAL_SESSION_PRECONDITION_FAILED'; END IF;
END $guard$;
CREATE TEMP TABLE financial_rpc_acl_before ON COMMIT DROP AS SELECT oid,proacl,proowner FROM pg_proc WHERE oid IN (to_regprocedure('public.mwd_contribute_demo(bigint,uuid)'),to_regprocedure('public.mwd_conversion_confirm_demo(uuid)'),to_regprocedure('public.mwd_conversion_quote_demo(text,bigint,uuid)'),to_regprocedure('public.mwd_pay_merchant_demo(uuid)'),to_regprocedure('public.mwd_transfer_demo(text,bigint,uuid)'));
-- PROPOSAL: require a current session before financial mutations and replay responses.
-- Keep existing balance constraints, ownership and idempotency unchanged.

CREATE OR REPLACE FUNCTION public.mwd_contribute_demo(p_amount_cents bigint, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_actor uuid := auth.uid();
  v_balance bigint;
  v_reserved bigint;
  v_existing public.mwd_operations%rowtype;
  v_operation_id uuid;
begin
  if v_actor is null or not mwd_pickup_private.has_live_reservation_session_v1() then
    raise exception 'Debes iniciar sesion' using errcode='42501';
  end if;
  if p_request_id is null or p_amount_cents is null
    or p_amount_cents < 1 or p_amount_cents > 100000000 then
    raise exception 'Solicitud o cantidad invalida';
  end if;

  select w.balance_cents, w.reserved_cents into v_balance, v_reserved from public.mwd_wallets w
    where w.user_id = v_actor for update;
  if not found then
    raise exception 'Cuenta de prueba no disponible';
  end if;

  select * into v_existing from public.mwd_operations o
    where o.actor_id = v_actor and o.request_id = p_request_id;
  if found then
    if v_existing.kind <> 'contribution'
      or v_existing.source_user_id <> v_actor
      or v_existing.amount_cents <> p_amount_cents then
      raise exception 'Identificador ya usado para otra operacion';
    end if;
    return jsonb_build_object('status', 'already_processed',
      'operation_id', v_existing.id, 'balance_cents', v_balance);
  end if;

  if v_balance - v_reserved < p_amount_cents then
    raise exception 'Saldo ficticio disponible insuficiente';
  end if;

  update public.mwd_wallets
    set balance_cents = balance_cents - p_amount_cents
    where user_id = v_actor;

  insert into public.mwd_operations
    (actor_id, request_id, kind, source_user_id, amount_cents)
    values (v_actor, p_request_id, 'contribution', v_actor, p_amount_cents)
    returning id into v_operation_id;

  return jsonb_build_object('status', 'ok',
    'operation_id', v_operation_id, 'balance_cents', v_balance - p_amount_cents);
end
$function$;

CREATE OR REPLACE FUNCTION public.mwd_conversion_confirm_demo(p_quote_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user uuid := auth.uid();
  v_quote mwd_swap_private.demo_quotes%rowtype;
  v_conversion_id uuid;
  v_locked integer;
  v_user_from bigint;
  v_user_to bigint;
  v_pool_to bigint;
begin
  if v_user is null or not mwd_pickup_private.has_live_reservation_session_v1() then raise exception 'Inicia sesión' using errcode='42501'; end if;
  if p_quote_id is null then raise exception 'Falta cotización' using errcode='22023'; end if;
  select * into v_quote from mwd_swap_private.demo_quotes q
    where q.id=p_quote_id and q.user_id=v_user for update;
  if not found then raise exception 'Cotización no disponible' using errcode='22023'; end if;
  if v_quote.status='executed' then
    select id into v_conversion_id from mwd_swap_private.demo_conversions
      where quote_id=p_quote_id and user_id=v_user;
    if v_conversion_id is null then
      raise exception 'Asiento pendiente de reconciliación' using errcode='55000';
    end if;
    return jsonb_build_object('status','already_processed','conversionId',v_conversion_id,
      'quoteId',p_quote_id,'realPaymentsEnabled',false);
  end if;
  if v_quote.expires_at<=clock_timestamp() then
    raise exception 'Cotización vencida. Solicita otra.' using errcode='22023';
  end if;
  perform mwd_swap_private.ensure_demo_balances(v_user);
  -- Orden global de bloqueos: pool COIN, STABLE, luego usuario COIN, STABLE.
  perform 1 from mwd_swap_private.demo_pool order by asset_code for update;
  get diagnostics v_locked=row_count;
  if v_locked<>2 then raise exception 'Falta saldo de la bolsa de prueba'; end if;
  perform 1 from mwd_swap_private.demo_balances where user_id=v_user
    order by asset_code for update;
  get diagnostics v_locked=row_count;
  if v_locked<>2 then raise exception 'Faltan saldos de demostración'; end if;
  select balance_micro into v_user_from from mwd_swap_private.demo_balances
    where user_id=v_user and asset_code=v_quote.from_asset;
  select balance_micro into v_user_to from mwd_swap_private.demo_balances
    where user_id=v_user and asset_code=v_quote.to_asset;
  select balance_micro into v_pool_to from mwd_swap_private.demo_pool
    where asset_code=v_quote.to_asset;
  if v_user_from<v_quote.amount_in_micro then
    raise exception 'Saldo de prueba insuficiente' using errcode='22023';
  end if;
  if v_pool_to<v_quote.amount_out_micro then
    raise exception 'Liquidez ficticia de prueba insuficiente' using errcode='22023';
  end if;
  if v_user_to>100000000000000-v_quote.amount_out_micro then
    raise exception 'Límite de saldo de prueba' using errcode='22023';
  end if;

  update mwd_swap_private.demo_balances
    set balance_micro=balance_micro-v_quote.amount_in_micro,updated_at=now()
    where user_id=v_user and asset_code=v_quote.from_asset;
  update mwd_swap_private.demo_pool
    set balance_micro=balance_micro+v_quote.amount_in_micro
    where asset_code=v_quote.from_asset;
  update mwd_swap_private.demo_pool
    set balance_micro=balance_micro-v_quote.amount_out_micro
    where asset_code=v_quote.to_asset;
  update mwd_swap_private.demo_balances
    set balance_micro=balance_micro+v_quote.amount_out_micro,updated_at=now()
    where user_id=v_user and asset_code=v_quote.to_asset;

  insert into mwd_swap_private.demo_conversions
    (quote_id,user_id,from_asset,to_asset,amount_in_micro,
     amount_out_micro,fee_out_micro,stable_per_coin)
  values (v_quote.id,v_user,v_quote.from_asset,v_quote.to_asset,v_quote.amount_in_micro,
          v_quote.amount_out_micro,v_quote.fee_out_micro,v_quote.stable_per_coin)
  returning id into v_conversion_id;

  insert into mwd_swap_private.demo_journal
    (conversion_id,asset_code,account_type,delta_micro)
  values (v_conversion_id,v_quote.from_asset,'user',-v_quote.amount_in_micro),
         (v_conversion_id,v_quote.from_asset,'sandbox_pool',v_quote.amount_in_micro),
         (v_conversion_id,v_quote.to_asset,'sandbox_pool',-v_quote.amount_out_micro),
         (v_conversion_id,v_quote.to_asset,'user',v_quote.amount_out_micro);

  update mwd_swap_private.demo_quotes set status='executed',executed_at=now()
    where id=v_quote.id;
  return jsonb_build_object('status','ok','conversionId',v_conversion_id,
    'quoteId',v_quote.id,'fromAsset',v_quote.from_asset,'toAsset',v_quote.to_asset,
    'amountInMicro',v_quote.amount_in_micro,'amountOutMicro',v_quote.amount_out_micro,
    'feeOutMicro',v_quote.fee_out_micro,'realPaymentsEnabled',false);
end; $function$;

CREATE OR REPLACE FUNCTION public.mwd_conversion_quote_demo(p_from_asset text, p_amount_micro bigint, p_client_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user uuid := auth.uid();
  v_to text;
  v_rate mwd_swap_private.demo_rates%rowtype;
  v_quote mwd_swap_private.demo_quotes%rowtype;
  v_gross bigint;
  v_fee bigint;
  v_net bigint;
begin
  if v_user is null or not mwd_pickup_private.has_live_reservation_session_v1() then raise exception 'Inicia sesión' using errcode='42501'; end if;
  if p_from_asset is null or p_from_asset not in ('COIN','STABLE')
     or p_amount_micro is null or p_amount_micro not between 1000000 and 10000000000
     or p_client_request_id is null then
    raise exception 'Solicitud de conversión inválida' using errcode='22023';
  end if;
  v_to := case when p_from_asset='COIN' then 'STABLE' else 'COIN' end;
  perform mwd_swap_private.ensure_demo_balances(v_user);
  select * into v_quote from mwd_swap_private.demo_quotes q
  where q.user_id=v_user and q.client_request_id=p_client_request_id;
  if found then
    if v_quote.from_asset<>p_from_asset or v_quote.amount_in_micro<>p_amount_micro then
      raise exception 'Identificador reutilizado con otros parámetros' using errcode='22023';
    end if;
  else
    select * into v_rate from mwd_swap_private.demo_rates
      where id='sandbox_v1' and active=true;
    if not found then
      raise exception 'Simulador de cotizaciones no disponible' using errcode='22023';
    end if;
    v_gross := case when p_from_asset='COIN'
      then floor(p_amount_micro::numeric * v_rate.stable_per_coin)::bigint
      else floor(p_amount_micro::numeric / v_rate.stable_per_coin)::bigint end;
    v_fee := ceil(v_gross::numeric * v_rate.fee_bps / 10000)::bigint;
    v_net := v_gross-v_fee;
    if v_net<=0 then raise exception 'Importe menor que el mínimo del simulador' using errcode='22023'; end if;
    insert into mwd_swap_private.demo_quotes
      (user_id,client_request_id,from_asset,to_asset,amount_in_micro,
       gross_out_micro,fee_out_micro,amount_out_micro,stable_per_coin,expires_at)
    values (v_user,p_client_request_id,p_from_asset,v_to,p_amount_micro,
       v_gross,v_fee,v_net,v_rate.stable_per_coin,clock_timestamp()+interval '90 seconds')
    on conflict (user_id,client_request_id) do nothing;
    -- Captura simultaneidad de la misma solicitud.
    select * into v_quote from mwd_swap_private.demo_quotes q
    where q.user_id=v_user and q.client_request_id=p_client_request_id;
    if v_quote.from_asset<>p_from_asset or v_quote.amount_in_micro<>p_amount_micro then
      raise exception 'Identificador reutilizado con otros parámetros' using errcode='22023';
    end if;
  end if;
  return jsonb_build_object(
    'quoteId',v_quote.id,'status',v_quote.status,'provider','synthetic_sandbox',
    'fromAsset',v_quote.from_asset,'toAsset',v_quote.to_asset,
    'amountInMicro',v_quote.amount_in_micro,'grossOutMicro',v_quote.gross_out_micro,
    'feeOutMicro',v_quote.fee_out_micro,'amountOutMicro',v_quote.amount_out_micro,
    'stablePerCoin',v_quote.stable_per_coin,'expiresAt',v_quote.expires_at,
    'realPaymentsEnabled',false,'priceIsReal',false
  );
end; $function$;

CREATE OR REPLACE FUNCTION public.mwd_pay_merchant_demo(p_payment_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_actor uuid := auth.uid(); v_request public.mwd_payment_requests%rowtype; v_code text; v_result jsonb;
begin
 if v_actor is null or not mwd_pickup_private.has_live_reservation_session_v1() then raise exception 'Debes iniciar sesion' using errcode='42501'; end if;
 if p_payment_id is null then raise exception 'Solicitud invalida'; end if;
 select * into v_request from public.mwd_payment_requests where id=p_payment_id for update;
 if not found then raise exception 'Solicitud no disponible'; end if;
 if v_request.merchant_user_id=v_actor then raise exception 'No puedes pagarte a ti mismo'; end if;
 if v_request.currency_code <> 'MWD' then raise exception 'Solo pagos de prueba'; end if;
 if v_request.status = 'paid' then
   if exists(select 1 from public.mwd_operations where actor_id=v_actor and request_id=p_payment_id and destination_user_id=v_request.merchant_user_id and amount_cents=v_request.amount_cents) then
     return jsonb_build_object('status','already_processed','payment_id',p_payment_id);
   end if;
   raise exception 'Solicitud ya pagada';
 end if;
 if v_request.status <> 'pending' then raise exception 'Solicitud no disponible'; end if;
 select account_code into v_code from public.mwd_wallets where user_id=v_request.merchant_user_id;
 if v_code is null then raise exception 'Comercio sin billetera de prueba'; end if;
 v_result := public.mwd_transfer_demo(v_code,v_request.amount_cents,p_payment_id);
 update public.mwd_payment_requests set status='paid' where id=p_payment_id;
 return jsonb_build_object('status','ok','payment_id',p_payment_id,'transfer',v_result);
end $function$;

CREATE OR REPLACE FUNCTION public.mwd_transfer_demo(p_recipient_code text, p_amount_cents bigint, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_actor uuid := auth.uid();
  v_destination uuid;
  v_locked integer;
  v_balance bigint;
  v_reserved bigint;
  v_destination_balance bigint;
  v_existing public.mwd_operations%rowtype;
  v_operation_id uuid;
begin
  if v_actor is null or not mwd_pickup_private.has_live_reservation_session_v1() then
    raise exception 'Debes iniciar sesion' using errcode='42501';
  end if;
  if p_request_id is null or p_amount_cents is null
    or p_amount_cents < 1 or p_amount_cents > 100000000 then
    raise exception 'Solicitud o cantidad invalida';
  end if;
  if p_recipient_code is null or char_length(btrim(p_recipient_code)) > 40 then
    raise exception 'Codigo de destino invalido';
  end if;

  select w.user_id into v_destination
  from public.mwd_wallets w
  where w.account_code = upper(btrim(p_recipient_code));
  if v_destination is null or v_destination = v_actor then
    raise exception 'Cuenta destinataria no disponible';
  end if;

  perform w.user_id from public.mwd_wallets w
  where w.user_id in (v_actor, v_destination)
  order by w.user_id for update;
  get diagnostics v_locked = row_count;
  if v_locked <> 2 then
    raise exception 'Cuenta de prueba no disponible';
  end if;

  select * into v_existing from public.mwd_operations o
  where o.actor_id = v_actor and o.request_id = p_request_id;
  if found then
    if v_existing.kind <> 'transfer' or v_existing.source_user_id <> v_actor
      or v_existing.destination_user_id <> v_destination
      or v_existing.amount_cents <> p_amount_cents then
      raise exception 'Identificador ya usado para otra operacion';
    end if;
    select w.balance_cents into v_balance from public.mwd_wallets w where w.user_id = v_actor;
    return jsonb_build_object('status', 'already_processed',
      'operation_id', v_existing.id, 'balance_cents', v_balance);
  end if;

  select w.balance_cents, w.reserved_cents into v_balance, v_reserved from public.mwd_wallets w where w.user_id = v_actor;
  select w.balance_cents into v_destination_balance
    from public.mwd_wallets w where w.user_id = v_destination;
  if v_balance - v_reserved < p_amount_cents then
    raise exception 'Saldo ficticio disponible insuficiente';
  end if;
  if v_destination_balance > 100000000000 - p_amount_cents then
    raise exception 'Limite de saldo ficticio alcanzado';
  end if;

  update public.mwd_wallets
    set balance_cents = balance_cents - p_amount_cents
    where user_id = v_actor;
  update public.mwd_wallets
    set balance_cents = balance_cents + p_amount_cents
    where user_id = v_destination;

  insert into public.mwd_operations
    (actor_id, request_id, kind, source_user_id, destination_user_id, amount_cents)
    values (v_actor, p_request_id, 'transfer', v_actor, v_destination, p_amount_cents)
    returning id into v_operation_id;

  return jsonb_build_object('status', 'ok',
    'operation_id', v_operation_id, 'balance_cents', v_balance - p_amount_cents);
end
$function$;

DO $guard$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_temp.financial_rpc_acl_before b LEFT JOIN pg_proc p ON p.oid=b.oid WHERE p.oid IS NULL OR p.proacl IS DISTINCT FROM b.proacl OR p.proowner IS DISTINCT FROM b.proowner)
 OR (SELECT count(*) FROM pg_proc WHERE oid IN (to_regprocedure('public.mwd_contribute_demo(bigint,uuid)'),to_regprocedure('public.mwd_conversion_confirm_demo(uuid)'),to_regprocedure('public.mwd_conversion_quote_demo(text,bigint,uuid)'),to_regprocedure('public.mwd_pay_merchant_demo(uuid)'),to_regprocedure('public.mwd_transfer_demo(text,bigint,uuid)')) AND prosrc LIKE '%has_live_reservation_session_v1()%')<>5
 THEN RAISE EXCEPTION 'FINANCIAL_SESSION_POSTCONDITION_FAILED'; END IF;
END $guard$;
COMMIT;
