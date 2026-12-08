-- REVIEW ONLY. Not a migration. Never execute on hosted DEMO.
-- Derived from f906cec5452b39f32fe107537f9aeb01197033c9:scripts/proposals/demo-financial-live-session-guard.sql. Requires fresh-session helper v2.
-- Preserve synthetic price, existing quote lifetime and replay semantics.
-- Compare current catalogue and fee/asset constraints before integration.
BEGIN;
DO $review$ BEGIN RAISE EXCEPTION 'MWD_FRESH_QUOTE_REVIEW_ONLY'; END $review$;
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
  if v_user is null or mwd_pickup_private.has_fresh_reservation_session_v2() IS NOT TRUE then raise exception 'Inicia sesión' using errcode='42501'; end if;
  if p_from_asset is null or p_from_asset not in ('COIN','STABLE')
     or p_amount_micro is null or p_amount_micro not between 1000000 and 10000000000
     or p_client_request_id is null then
    raise exception 'Solicitud de conversión inválida' using errcode='22023';
  end if;
  v_to := case when p_from_asset='COIN' then 'STABLE' else 'COIN' end;
  perform mwd_swap_private.ensure_demo_balances(v_user);
  if mwd_pickup_private.has_fresh_reservation_session_v2() IS NOT TRUE then raise exception 'Inicia sesión' using errcode='42501'; end if;
  select * into v_quote from mwd_swap_private.demo_quotes q
  where q.user_id=v_user and q.client_request_id=p_client_request_id;
  if found then
    if v_quote.id IS NULL OR v_quote.from_asset IS DISTINCT FROM p_from_asset OR v_quote.to_asset IS DISTINCT FROM v_to OR v_quote.amount_in_micro IS DISTINCT FROM p_amount_micro then
      raise exception 'Identificador reutilizado con otros parámetros' using errcode='22023';
    end if;
  else
    select * into v_rate from mwd_swap_private.demo_rates
      where id='sandbox_v1' and active=true;
    if not found then
      raise exception 'Simulador de cotizaciones no disponible' using errcode='22023';
    end if;
    if v_rate.stable_per_coin IS NULL OR v_rate.stable_per_coin <= 0 OR v_rate.stable_per_coin::text IN ('NaN','Infinity','-Infinity')
       OR v_rate.fee_bps IS NULL OR v_rate.fee_bps NOT BETWEEN 0 AND 10000 THEN
      raise exception 'Tarifa de prueba no verificable' using errcode='55000';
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
    if v_quote.id IS NULL OR v_quote.from_asset IS DISTINCT FROM p_from_asset OR v_quote.to_asset IS DISTINCT FROM v_to OR v_quote.amount_in_micro IS DISTINCT FROM p_amount_micro then
      raise exception 'Identificador reutilizado con otros parámetros' using errcode='22023';
    end if;
  end if;
  if mwd_pickup_private.has_fresh_reservation_session_v2() IS NOT TRUE then raise exception 'Inicia sesión' using errcode='42501'; end if;
  if v_quote.id IS NULL OR v_quote.expires_at IS NULL OR v_quote.status IS NULL
     OR v_quote.gross_out_micro IS NULL OR v_quote.fee_out_micro IS NULL OR v_quote.amount_out_micro IS NULL
     OR v_quote.gross_out_micro <= 0 OR v_quote.fee_out_micro < 0 OR v_quote.amount_out_micro <= 0
     OR v_quote.gross_out_micro::numeric - v_quote.fee_out_micro::numeric IS DISTINCT FROM v_quote.amount_out_micro::numeric
     OR v_quote.stable_per_coin IS NULL OR v_quote.stable_per_coin <= 0 OR v_quote.stable_per_coin::text IN ('NaN','Infinity','-Infinity') THEN
    raise exception 'Cotización de prueba no verificable' using errcode='55000';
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


-- No change to deployed grants or pricing proposed by this draft.
ROLLBACK;
