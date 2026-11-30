\set ON_ERROR_STOP on
DO $$ BEGIN IF current_database()<>'mwd_recovery_fixture' THEN RAISE EXCEPTION 'wrong database'; END IF; END $$;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE SCHEMA auth;
CREATE SCHEMA mwd_pickup_private;
CREATE SCHEMA mwd_swap_private;
CREATE TABLE auth.users(id uuid PRIMARY KEY,is_anonymous boolean NOT NULL DEFAULT false,deleted_at timestamptz,banned_until timestamptz);
CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid REFERENCES auth.users(id),not_after timestamptz);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('fixture.user_id',true),'')::uuid $$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('fixture.jwt',true),'')::jsonb,'{}'::jsonb) $$;
CREATE TABLE public.mwd_wallets(user_id uuid PRIMARY KEY,account_code text);
CREATE TABLE public.mwd_operations(id uuid PRIMARY KEY,actor_id uuid,request_id uuid,kind text,source_user_id uuid,destination_user_id uuid,amount_cents bigint,created_at timestamptz DEFAULT now());
CREATE TABLE mwd_swap_private.demo_quotes(id uuid PRIMARY KEY,user_id uuid,status text,expires_at timestamptz,from_asset text,to_asset text,amount_in_micro bigint,amount_out_micro bigint,fee_out_micro bigint);
CREATE TABLE mwd_swap_private.demo_conversions(id uuid PRIMARY KEY,quote_id uuid,user_id uuid,from_asset text,to_asset text,amount_in_micro bigint,amount_out_micro bigint,fee_out_micro bigint,stable_per_coin numeric,settled_at timestamptz);
CREATE TABLE mwd_swap_private.demo_balances(user_id uuid,asset_code text,balance_micro bigint,PRIMARY KEY(user_id,asset_code));
CREATE FUNCTION mwd_swap_private.ensure_demo_balances(u uuid) RETURNS void LANGUAGE sql AS $$ INSERT INTO mwd_swap_private.demo_balances VALUES (u,'COIN',1000000),(u,'STABLE',1000000) ON CONFLICT DO NOTHING $$;
\ir ../proposals/demo-reservation-session-guard.sql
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
REVOKE ALL ON FUNCTION public.mwd_conversion_reconcile_demo(uuid),public.mwd_conversion_wallet_demo(),public.mwd_operation_status_demo(uuid),public.mwd_pending_recipient_check_demo(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.mwd_conversion_reconcile_demo(uuid),public.mwd_conversion_wallet_demo(),public.mwd_operation_status_demo(uuid),public.mwd_pending_recipient_check_demo(uuid,text) TO authenticated;
SELECT set_config('mwd.disposable_fixture','recovery-session-20261130',false);
\ir ../proposals/demo-recovery-session-rehearsal.sql
INSERT INTO auth.users(id) VALUES ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
INSERT INTO auth.sessions(id,user_id) VALUES ('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002');
INSERT INTO public.mwd_wallets VALUES ('00000000-0000-4000-8000-000000000001','MWD-0000000000000001'),('00000000-0000-4000-8000-000000000002','MWD-0000000000000002');
INSERT INTO public.mwd_operations(id,actor_id,request_id,kind,source_user_id,amount_cents) VALUES ('30000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','contribution','00000000-0000-4000-8000-000000000001',100);
INSERT INTO mwd_swap_private.demo_quotes VALUES ('20000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','quoted',clock_timestamp()+interval '1 hour','STABLE','COIN',1000000,2000000,0);
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000001',false);
SELECT set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000001"}',false);
SET ROLE authenticated;
DO $$ BEGIN
 IF public.mwd_conversion_reconcile_demo('20000000-0000-4000-8000-000000000001')->>'status' IS DISTINCT FROM 'quoted'
 OR public.mwd_conversion_wallet_demo()->>'coinMicro' IS DISTINCT FROM '1000000'
 OR public.mwd_operation_status_demo('40000000-0000-4000-8000-000000000001')->>'status' IS DISTINCT FROM 'processed'
 OR public.mwd_pending_recipient_check_demo('40000000-0000-4000-8000-000000000001','MWD-0000000000000002')->>'status' IS DISTINCT FROM 'processed' THEN RAISE EXCEPTION 'valid session failed'; END IF;
END $$;
RESET ROLE;
DELETE FROM auth.sessions WHERE id='10000000-0000-4000-8000-000000000001';
SET ROLE authenticated;
DO $$ BEGIN
 BEGIN PERFORM public.mwd_conversion_reconcile_demo('20000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'unexpected success'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.mwd_conversion_wallet_demo(); RAISE EXCEPTION 'unexpected success'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.mwd_operation_status_demo('40000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'unexpected success'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.mwd_pending_recipient_check_demo('40000000-0000-4000-8000-000000000001','MWD-0000000000000002'); RAISE EXCEPTION 'unexpected success'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000002',false);
SELECT set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000002"}',false);
DO $$ BEGIN
 BEGIN PERFORM public.mwd_conversion_reconcile_demo('20000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'unexpected access'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 IF public.mwd_operation_status_demo('40000000-0000-4000-8000-000000000001')->>'status' IS DISTINCT FROM 'unconfirmed' OR public.mwd_pending_recipient_check_demo('40000000-0000-4000-8000-000000000001','MWD-0000000000000002')->>'status' IS DISTINCT FROM 'unconfirmed' THEN RAISE EXCEPTION 'cross-account disclosure'; END IF;
END $$;
RESET ROLE;
DO $$ BEGIN IF (SELECT count(*) FROM mwd_swap_private.demo_balances)<>2 OR (SELECT count(*) FROM public.mwd_operations)<>1 THEN RAISE EXCEPTION 'unexpected mutation'; END IF; END $$;
\echo PASS recovery session rehearsal
