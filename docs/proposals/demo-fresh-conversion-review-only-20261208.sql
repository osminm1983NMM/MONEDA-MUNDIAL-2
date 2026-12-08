-- REVIEW ONLY. Never run on hosted DEMO. Not a migration.
-- Derived from 837a9e79ff732aaa43551ec7263f7f6a1e2a3525:tests/financial/conversion-final-expiry-baseline.sql.
-- Retains final-expiry check from the separate rehearsal; does not replace
-- the independent paused-conversion trigger or its proposed expiry guard.
-- Review current catalogue and all later security changes before integration.
BEGIN;
DO $review$ BEGIN RAISE EXCEPTION 'MWD_FRESH_CONVERSION_REVIEW_ONLY'; END $review$;
-- Exact public RPC body only; no customer data. Disposable fixture only.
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
  if v_user is null or mwd_pickup_private.has_fresh_reservation_session_v2() IS NOT TRUE then raise exception 'Inicia sesión' using errcode='42501'; end if;
  if p_quote_id is null then raise exception 'Falta cotización' using errcode='22023'; end if;
  select * into v_quote from mwd_swap_private.demo_quotes q
    where q.id=p_quote_id and q.user_id=v_user for update;
  if not found then raise exception 'Cotización no disponible' using errcode='22023'; end if;
  if mwd_pickup_private.has_fresh_reservation_session_v2() IS NOT TRUE then raise exception 'Inicia sesión' using errcode='42501'; end if;
  if v_quote.status='executed' then
    select id into v_conversion_id from mwd_swap_private.demo_conversions
      where quote_id=p_quote_id and user_id=v_user;
    if v_conversion_id is null then
      raise exception 'Asiento pendiente de reconciliación' using errcode='55000';
    end if;
  if mwd_pickup_private.has_fresh_reservation_session_v2() IS NOT TRUE then raise exception 'Inicia sesión' using errcode='42501'; end if;
    return jsonb_build_object('status','already_processed','conversionId',v_conversion_id,
      'quoteId',p_quote_id,'realPaymentsEnabled',false);
  end if;
  if v_quote.status IS DISTINCT FROM 'quoted' OR v_quote.expires_at IS NULL then raise exception 'Cotización no disponible' using errcode='22023'; end if;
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

  if mwd_pickup_private.has_fresh_reservation_session_v2() IS NOT TRUE then raise exception 'Inicia sesión' using errcode='42501'; end if;
  if v_quote.expires_at<=clock_timestamp() then
    raise exception 'Cotización vencida. Solicita otra.' using errcode='22023';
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
  if mwd_pickup_private.has_fresh_reservation_session_v2() IS NOT TRUE then raise exception 'Inicia sesión' using errcode='42501'; end if;
  return jsonb_build_object('status','ok','conversionId',v_conversion_id,
    'quoteId',v_quote.id,'fromAsset',v_quote.from_asset,'toAsset',v_quote.to_asset,
    'amountInMicro',v_quote.amount_in_micro,'amountOutMicro',v_quote.amount_out_micro,
    'feeOutMicro',v_quote.fee_out_micro,'realPaymentsEnabled',false);
end; $function$;

-- No changes to existing privileges are proposed by this draft.
ROLLBACK;
