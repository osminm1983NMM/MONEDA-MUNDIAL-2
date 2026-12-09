-- Synthetic fixture only. Run after explicit authorization in an empty isolated PG17 database.
-- Must be provisioned independently and pre-marked, not a hosted project.
\set ON_ERROR_STOP on
BEGIN;
DO $fixture$
BEGIN
 IF current_database()<>'mwd_conversion_reconcile_integrity_fixture'
 OR current_setting('server_version_num')::int/10000<>17
 OR shobj_description((SELECT oid FROM pg_database WHERE datname=current_database()),'pg_database') IS DISTINCT FROM 'MWD_DISPOSABLE_RECONCILE_INTEGRITY_20261209'
 OR EXISTS(SELECT 1 FROM pg_namespace WHERE nspname IN ('auth','mwd_pickup_private','mwd_swap_private'))
 OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role'))
 OR EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public')
 THEN RAISE EXCEPTION 'EMPTY_DISPOSABLE_FIXTURE_REQUIRED'; END IF;
END $fixture$;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;
CREATE SCHEMA auth;
CREATE SCHEMA mwd_pickup_private;
CREATE SCHEMA mwd_swap_private;
CREATE TABLE auth.users(id uuid PRIMARY KEY,is_anonymous boolean NOT NULL DEFAULT false,deleted_at timestamptz,banned_until timestamptz);
CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid REFERENCES auth.users(id),not_after timestamptz);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('fixture.user_id',true),'')::uuid $$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('fixture.jwt',true),'')::jsonb,'{}'::jsonb) $$;
CREATE TABLE mwd_swap_private.demo_quotes(id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES auth.users(id),status text NOT NULL,from_asset text NOT NULL,to_asset text NOT NULL,amount_in_micro bigint NOT NULL,amount_out_micro bigint NOT NULL,fee_out_micro bigint NOT NULL,stable_per_coin numeric NOT NULL,expires_at timestamptz NOT NULL);
CREATE TABLE mwd_swap_private.demo_conversions(id uuid PRIMARY KEY,quote_id uuid UNIQUE NOT NULL REFERENCES mwd_swap_private.demo_quotes(id),user_id uuid NOT NULL REFERENCES auth.users(id),from_asset text NOT NULL,to_asset text NOT NULL,amount_in_micro bigint NOT NULL,amount_out_micro bigint NOT NULL,fee_out_micro bigint NOT NULL,stable_per_coin numeric NOT NULL);
CREATE TABLE mwd_swap_private.demo_balances(asset_code text PRIMARY KEY,balance_micro bigint NOT NULL);
CREATE TABLE mwd_swap_private.demo_journal(id integer PRIMARY KEY,delta_micro bigint NOT NULL);
REVOKE ALL ON SCHEMA auth,mwd_pickup_private,mwd_swap_private FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL TABLES IN SCHEMA auth,mwd_swap_private FROM PUBLIC,anon,authenticated,service_role;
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
  IF v_user IS NULL OR NOT mwd_pickup_private.has_live_reservation_session_v1() THEN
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
REVOKE ALL ON FUNCTION public.mwd_conversion_reconcile_demo(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mwd_conversion_reconcile_demo(uuid) TO authenticated;
-- All fixture setup is transactional; the generator appends review and checks,
-- then rolls back the whole transaction. Never run as a standalone file.
