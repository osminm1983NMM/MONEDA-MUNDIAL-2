\set ON_ERROR_STOP on
DO $$ BEGIN
 IF current_database()<>'mwd_demo_isolated' OR (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database()) IS DISTINCT FROM 'MWD_DISPOSABLE_CONCURRENCY_TEST_ONLY' THEN RAISE EXCEPTION 'DISPOSABLE_DATABASE_REQUIRED'; END IF;
END $$;
-- Extend the 26 November replay to support the later session/available-balance contract.
-- These are synthetic Auth tables and a reserved balance column, not a complete hosted backup.
ALTER TABLE auth.users ADD COLUMN is_anonymous boolean NOT NULL DEFAULT false, ADD COLUMN deleted_at timestamptz, ADD COLUMN banned_until timestamptz;
CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES auth.users(id),not_after timestamptz);
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$ SELECT coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb) $$;
ALTER TABLE public.mwd_wallets ADD COLUMN reserved_cents bigint NOT NULL DEFAULT 0 CHECK(reserved_cents>=0 AND reserved_cents<=balance_cents);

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

BEGIN;
SET LOCAL lock_timeout='2s';
DO $probe$
DECLARE a constant uuid:='f1a00000-0000-4000-8000-000000000001';
 b constant uuid:='f1a00000-0000-4000-8000-000000000002';
 c constant uuid:='f1a00000-0000-4000-8000-000000000003';
 v_request constant uuid:='f1a00000-0000-4000-8000-000000000011'; merchant_code text; payment jsonb; ordinary jsonb;
 retry jsonb; history jsonb; ordinary_id uuid; paid_operation uuid; misclassified boolean;
BEGIN
 IF current_database()<>'mwd_demo_isolated' OR
 (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database()) IS DISTINCT FROM 'MWD_DISPOSABLE_CONCURRENCY_TEST_ONLY'
 THEN RAISE EXCEPTION 'DISPOSABLE_DATABASE_REQUIRED'; END IF;
 IF (SELECT count(*) FROM auth.users)<>2 OR
 (SELECT count(*) FROM auth.users WHERE ((id=a AND email='fixture-a@example.invalid') OR (id=b AND email='fixture-b@example.invalid')) AND coalesce(encrypted_password,'')='')<>2
 OR EXISTS(SELECT 1 FROM public.mwd_merchants) OR EXISTS(SELECT 1 FROM public.mwd_payment_requests)
 THEN RAISE EXCEPTION 'SYNTHETIC_FIXTURES_REQUIRED'; END IF;
 IF EXISTS(SELECT 1 FROM mwd_finance_private.demo_fee_routes WHERE real_payments_enabled IS DISTINCT FROM false)
 THEN RAISE EXCEPTION 'REAL_PAYMENTS_MUST_BE_DISABLED'; END IF;
 INSERT INTO auth.users(id,aud,role,email,created_at,updated_at)
 VALUES(c,'authenticated','authenticated','fixture-c@example.invalid',now(),now());
 INSERT INTO auth.sessions(id,user_id) SELECT id,id FROM auth.users;
 SELECT account_code INTO STRICT merchant_code FROM public.mwd_wallets WHERE user_id=b;
 INSERT INTO public.mwd_merchants(owner_user_id,business_name,country_code) VALUES(b,'Synthetic receipt probe','HN');
 INSERT INTO public.mwd_payment_requests(id,merchant_user_id,amount_cents) VALUES(v_request,b,100);
 PERFORM set_config('request.jwt.claim.sub',a::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated','is_anonymous',false,'session_id',a)::text,true);
 SET LOCAL ROLE authenticated;
 payment:=public.mwd_pay_merchant_demo(v_request);
 IF payment->>'status' IS DISTINCT FROM 'ok' THEN RAISE EXCEPTION 'Synthetic payment fixture failed'; END IF;
 RESET ROLE;
 PERFORM set_config('request.jwt.claim.sub',c::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',c,'role','authenticated','is_anonymous',false,'session_id',c)::text,true);
 SET LOCAL ROLE authenticated;
 ordinary:=public.mwd_transfer_demo(merchant_code,100,v_request);
 RESET ROLE;
 IF ordinary->>'status' IS DISTINCT FROM 'ok' THEN RAISE EXCEPTION 'Legacy collision fixture failed'; END IF;
 IF (SELECT status FROM public.mwd_payment_requests WHERE id=v_request) IS DISTINCT FROM 'paid'
 THEN RAISE EXCEPTION 'Legacy paid fixture missing'; END IF;
END $probe$;


-- PROPOSAL ONLY: existing historical payments remain unverified; no guessed payer.
-- Dedicated disposable fixture only. Caller owns transaction; never use in hosted DEMO.
-- Composes prior legacy alternative with active-session protection; v2 client still pending.
-- CANDIDATE ONLY. Requires outer transaction in disposable PostgreSQL; never deploy.
DO $guard$
BEGIN
 IF current_database()<>'mwd_demo_isolated' OR
 (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database()) IS DISTINCT FROM 'MWD_DISPOSABLE_CONCURRENCY_TEST_ONLY'
 THEN RAISE EXCEPTION 'DISPOSABLE_DATABASE_REQUIRED'; END IF;
 IF EXISTS(SELECT 1 FROM mwd_finance_private.demo_fee_routes WHERE real_payments_enabled IS DISTINCT FROM false)
 THEN RAISE EXCEPTION 'REAL_PAYMENTS_MUST_BE_DISABLED'; END IF;
 -- Never infer the historical payer from a coincident reference, amount or destination.
 -- Freeze existing request writes before checking for legacy paid rows.
 LOCK TABLE public.mwd_payment_requests IN SHARE ROW EXCLUSIVE MODE;
 -- Alternative: freeze paid request identities, never infer a historical payer.
END $guard$;
CREATE TABLE mwd_finance_private.demo_merchant_legacy_unverified(
 payment_id uuid PRIMARY KEY REFERENCES public.mwd_payment_requests(id)
);
ALTER TABLE mwd_finance_private.demo_merchant_legacy_unverified ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON mwd_finance_private.demo_merchant_legacy_unverified FROM PUBLIC,anon,authenticated,service_role;
INSERT INTO mwd_finance_private.demo_merchant_legacy_unverified(payment_id)
 SELECT id FROM public.mwd_payment_requests WHERE status='paid';
CREATE TABLE mwd_finance_private.demo_merchant_settlements(
 payment_id uuid PRIMARY KEY REFERENCES public.mwd_payment_requests(id),
 operation_id uuid NOT NULL UNIQUE REFERENCES public.mwd_operations(id)
);
ALTER TABLE mwd_finance_private.demo_merchant_settlements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON mwd_finance_private.demo_merchant_settlements FROM PUBLIC,anon,authenticated,service_role;
create or replace function public.mwd_pay_merchant_demo(p_payment_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := auth.uid(); v_request public.mwd_payment_requests%rowtype; v_code text; v_result jsonb;
begin
 if v_actor is null or not mwd_pickup_private.has_live_reservation_session_v1() then raise exception 'Debes iniciar sesion' using errcode='42501'; end if;
 if p_payment_id is null then raise exception 'Solicitud invalida'; end if;
 select * into v_request from public.mwd_payment_requests where id=p_payment_id for update;
 if not found then raise exception 'Solicitud no disponible'; end if;
 if v_request.merchant_user_id=v_actor then raise exception 'No puedes pagarte a ti mismo'; end if;
 if v_request.currency_code <> 'MWD' then raise exception 'Solo pagos de prueba'; end if;
 if v_request.status = 'paid' then
   if exists(select 1 from mwd_finance_private.demo_merchant_settlements s
     join public.mwd_operations o on o.id=s.operation_id
     where s.payment_id=p_payment_id and o.actor_id=v_actor and o.source_user_id=v_actor
       and o.kind='transfer' and o.request_id=p_payment_id
       and o.destination_user_id=v_request.merchant_user_id and o.amount_cents=v_request.amount_cents) then
     return jsonb_build_object('status','already_processed','payment_id',p_payment_id);
   end if;
   raise exception 'Solicitud ya pagada';
 end if;
 if v_request.status <> 'pending' then raise exception 'Solicitud no disponible'; end if;
 select account_code into v_code from public.mwd_wallets where user_id=v_request.merchant_user_id;
 if v_code is null then raise exception 'Comercio sin billetera de prueba'; end if;
 v_result := public.mwd_transfer_demo(v_code,v_request.amount_cents,p_payment_id);
 if v_result->>'status' IS DISTINCT FROM 'ok' then
   raise exception 'Identificador ya usado para una transferencia distinta';
 end if;
 insert into mwd_finance_private.demo_merchant_settlements(payment_id,operation_id)
 values(p_payment_id,(v_result->>'operation_id')::uuid);
 update public.mwd_payment_requests set status='paid' where id=p_payment_id;
 return jsonb_build_object('status','ok','payment_id',p_payment_id,'transfer',v_result);
end $$;
create or replace function public.mwd_history_demo()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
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
      case when exists (
        select 1 from mwd_finance_private.demo_merchant_settlements s
        join public.mwd_payment_requests p on p.id=s.payment_id
        where s.operation_id=o.id and o.kind='transfer' and p.id = o.request_id
          and p.merchant_user_id = o.destination_user_id
          and p.amount_cents = o.amount_cents
          and p.status = 'paid'
      ) then true
      when exists (
        select 1 from mwd_finance_private.demo_merchant_legacy_unverified l
        join public.mwd_payment_requests p on p.id=l.payment_id
        where p.id=o.request_id and o.kind='transfer'
          and p.merchant_user_id=o.destination_user_id
          and p.amount_cents=o.amount_cents and p.status='paid'
      ) then null::boolean else false end as is_merchant_payment
    from public.mwd_operations o
    where auth.uid() is not null
      and (o.source_user_id = auth.uid() or o.destination_user_id = auth.uid())
    order by o.created_at desc
    limit 50
  ) h
 );
END;
$$;



-- Explicitly versioned read contract for a future Android revision.
-- Never make a client infer historical classification from a boolean.
CREATE FUNCTION public.mwd_history_receipts_v2_demo()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $receipt_v2$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Inicia sesión' USING ERRCODE='42501'; END IF;
 RETURN (
 SELECT coalesce(jsonb_agg(
  (e.item-'is_merchant_payment') || jsonb_build_object('receipt_status',
   CASE e.item->'is_merchant_payment'
    WHEN 'true'::jsonb THEN 'merchant_verified'
    WHEN 'false'::jsonb THEN 'ordinary'
    ELSE 'legacy_unverified' END)
  ORDER BY e.ordinality),'[]'::jsonb)
 FROM jsonb_array_elements(public.mwd_history_demo()) WITH ORDINALITY AS e(item,ordinality)
 WHERE auth.uid() IS NOT NULL
 );
END;
$receipt_v2$;
REVOKE ALL ON FUNCTION public.mwd_history_receipts_v2_demo() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mwd_history_receipts_v2_demo() TO authenticated;

DO $legacy_alternative$
DECLARE a constant uuid:='f1a00000-0000-4000-8000-000000000001';
 b constant uuid:='f1a00000-0000-4000-8000-000000000002';
 c constant uuid:='f1a00000-0000-4000-8000-000000000003';
 old_id constant uuid:='f1a00000-0000-4000-8000-000000000011';
 fresh_id uuid:=gen_random_uuid(); u uuid; h jsonb; v2 jsonb; r jsonb; rejected boolean; before_a bigint; before_b bigint; before_c bigint; new_operation uuid;
BEGIN
 IF (SELECT count(*) FROM mwd_finance_private.demo_merchant_legacy_unverified WHERE payment_id=old_id)<>1
 OR EXISTS(SELECT 1 FROM mwd_finance_private.demo_merchant_settlements)
 OR (SELECT status FROM public.mwd_payment_requests WHERE id=old_id) IS DISTINCT FROM 'paid'
 THEN RAISE EXCEPTION 'Legacy settlement was inferred or changed'; END IF;
 SELECT balance_cents INTO STRICT before_a FROM public.mwd_wallets WHERE user_id=a;
 SELECT balance_cents INTO STRICT before_b FROM public.mwd_wallets WHERE user_id=b;
 SELECT balance_cents INTO STRICT before_c FROM public.mwd_wallets WHERE user_id=c;
 FOREACH u IN ARRAY ARRAY[a,b,c] LOOP
  PERFORM set_config('request.jwt.claim.sub',u::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated','is_anonymous',false,'session_id',u)::text,true);
  SET LOCAL ROLE authenticated;
  h:=public.mwd_history_demo();
  v2:=public.mwd_history_receipts_v2_demo();
  RESET ROLE;
  IF (SELECT count(*) FROM jsonb_array_elements(h) e(item)
      JOIN public.mwd_operations o ON o.id=(item->>'id')::uuid
      WHERE o.request_id=old_id AND item->'is_merchant_payment'='null'::jsonb)
      <> (CASE WHEN u=b THEN 2 ELSE 1 END)
  THEN RAISE EXCEPTION 'Legacy history was assigned or lost'; END IF;
  IF jsonb_array_length(v2)<>jsonb_array_length(h)
  OR (SELECT count(*) FROM jsonb_array_elements(v2) e(item)
      JOIN public.mwd_operations o ON o.id=(item->>'id')::uuid
      WHERE o.request_id=old_id AND item->>'receipt_status'='legacy_unverified')
     <> (CASE WHEN u=b THEN 2 ELSE 1 END)
  OR EXISTS(SELECT 1 FROM jsonb_array_elements(v2) e(item)
     WHERE item ? 'is_merchant_payment' OR item->>'receipt_status' NOT IN ('merchant_verified','ordinary','legacy_unverified')
       OR item->>'receipt_status' IS NULL
       OR NOT EXISTS(SELECT 1 FROM public.mwd_operations o WHERE o.id=(item->>'id')::uuid AND (o.source_user_id=u OR o.destination_user_id=u)))
  THEN RAISE EXCEPTION 'Versioned history lost classification or ownership'; END IF;
  IF u<>b THEN
   rejected:=false;
   SET LOCAL ROLE authenticated;
   BEGIN
    PERFORM public.mwd_pay_merchant_demo(old_id);
   EXCEPTION WHEN raise_exception THEN
    IF SQLERRM IS DISTINCT FROM 'Solicitud ya pagada' THEN RAISE; END IF;
    rejected:=true;
   END;
   RESET ROLE;
   IF NOT rejected THEN RAISE EXCEPTION 'Legacy receipt replay accepted'; END IF;
  END IF;
 END LOOP;
 IF (SELECT balance_cents FROM public.mwd_wallets WHERE user_id=a) IS DISTINCT FROM before_a
 OR (SELECT balance_cents FROM public.mwd_wallets WHERE user_id=b) IS DISTINCT FROM before_b
 OR (SELECT balance_cents FROM public.mwd_wallets WHERE user_id=c) IS DISTINCT FROM before_c
 OR (SELECT count(*) FROM public.mwd_operations WHERE request_id=old_id)<>2
 THEN RAISE EXCEPTION 'Legacy retry changed financial state'; END IF;
 INSERT INTO public.mwd_payment_requests(id,merchant_user_id,amount_cents) VALUES(fresh_id,b,100);
 PERFORM set_config('request.jwt.claim.sub',a::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated','is_anonymous',false,'session_id',a)::text,true);
 SET LOCAL ROLE authenticated;
 r:=public.mwd_pay_merchant_demo(fresh_id);
 IF r->>'status' IS DISTINCT FROM 'ok' THEN RAISE EXCEPTION 'New payment failed'; END IF;
 new_operation:=(r->'transfer'->>'operation_id')::uuid;
 IF public.mwd_pay_merchant_demo(fresh_id)->>'status' IS DISTINCT FROM 'already_processed'
 THEN RAISE EXCEPTION 'New payment retry failed'; END IF;
 h:=public.mwd_history_demo();
 v2:=public.mwd_history_receipts_v2_demo();
 RESET ROLE;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(h) e(item) WHERE item->>'id'=new_operation::text AND item->'is_merchant_payment'='true'::jsonb)
 OR (SELECT operation_id FROM mwd_finance_private.demo_merchant_settlements WHERE payment_id=fresh_id) IS DISTINCT FROM new_operation
 OR (SELECT count(*) FROM mwd_finance_private.demo_merchant_settlements)<>1
 OR (SELECT count(*) FROM mwd_finance_private.demo_merchant_legacy_unverified)<>1
 OR (SELECT balance_cents FROM public.mwd_wallets WHERE user_id=a) IS DISTINCT FROM before_a-100
 OR (SELECT balance_cents FROM public.mwd_wallets WHERE user_id=b) IS DISTINCT FROM before_b+100
 OR (SELECT balance_cents FROM public.mwd_wallets WHERE user_id=c) IS DISTINCT FROM before_c
 OR (SELECT count(*) FROM public.mwd_operations WHERE request_id=fresh_id)<>1
 THEN RAISE EXCEPTION 'New receipt failed or changed historical state'; END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(v2) e(item)
   WHERE item->>'id'=new_operation::text AND item->>'receipt_status'='merchant_verified')
 OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(v2) e(item)
   JOIN public.mwd_operations o ON o.id=(item->>'id')::uuid
   WHERE o.request_id=old_id AND item->>'receipt_status'='legacy_unverified')
 OR has_function_privilege('anon','public.mwd_history_receipts_v2_demo()','EXECUTE')
 OR has_function_privilege('service_role','public.mwd_history_receipts_v2_demo()','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.mwd_history_receipts_v2_demo()','EXECUTE')
 THEN RAISE EXCEPTION 'Versioned history receipt or privileges mismatch'; END IF;
 IF has_table_privilege('anon','mwd_finance_private.demo_merchant_legacy_unverified','SELECT,INSERT,UPDATE,DELETE')
 OR has_table_privilege('authenticated','mwd_finance_private.demo_merchant_legacy_unverified','SELECT,INSERT,UPDATE,DELETE')
 OR has_table_privilege('service_role','mwd_finance_private.demo_merchant_legacy_unverified','SELECT,INSERT,UPDATE,DELETE')
 THEN RAISE EXCEPTION 'Legacy quarantine permissions exposed'; END IF;

 IF (SELECT count(*) FROM (
   SELECT o.id
   FROM public.mwd_operations o
   LEFT JOIN mwd_finance_private.ledger_transactions t ON t.external_reference='mwd-demo-transfer:'||o.id::text
   LEFT JOIN mwd_finance_private.ledger_entries e ON e.transaction_id=t.id
   LEFT JOIN mwd_finance_private.ledger_accounts la ON la.id=e.account_id
   WHERE o.request_id IN(old_id,fresh_id) AND o.kind='transfer'
   GROUP BY o.id,o.actor_id,o.destination_user_id,o.amount_cents
   HAVING count(DISTINCT t.id)=1 AND count(e.id)=2
     AND bool_and(t.status='posted' AND t.currency_code='MWD' AND t.transaction_kind='wallet_transfer')
     AND count(*) FILTER (WHERE e.entry_side='debit' AND e.amount_minor=o.amount_cents AND la.owner_user_id=o.actor_id AND la.currency_code='MWD')=1
     AND count(*) FILTER (WHERE e.entry_side='credit' AND e.amount_minor=o.amount_cents AND la.owner_user_id=o.destination_user_id AND la.currency_code='MWD')=1
 ) checked)<>3 THEN RAISE EXCEPTION 'Merchant ledger mismatch'; END IF;
 RAISE NOTICE 'PASS exact three double-entry transfer postings with correct owners and amounts';
 -- Revoke the payer session; the second account still reads its own receipt.
 DELETE FROM auth.sessions WHERE id=a;
 PERFORM set_config('request.jwt.claim.sub',a::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated','is_anonymous',false,'session_id',a)::text,true);
 SET LOCAL ROLE authenticated;
 BEGIN PERFORM public.mwd_pay_merchant_demo(fresh_id); RAISE EXCEPTION 'revoked merchant retry accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.mwd_history_receipts_v2_demo(); RAISE EXCEPTION 'revoked receipt history accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 RESET ROLE;
 PERFORM set_config('request.jwt.claim.sub',b::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',b,'role','authenticated','is_anonymous',false,'session_id',b)::text,true);
 SET LOCAL ROLE authenticated;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.mwd_history_receipts_v2_demo()) e WHERE e->>'id'=new_operation::text AND e->>'receipt_status'='merchant_verified') THEN RAISE EXCEPTION 'second account lost receipt'; END IF;
 RESET ROLE;
 RAISE NOTICE 'PASS revoked payer denied, merchant still sees verified receipt';
 RAISE NOTICE 'PASS versioned history: explicit classifications, ownership and restricted RPC';
 RAISE NOTICE 'PASS alternative: legacy ambiguity preserved without assigning receipts, no replay debit, new payment exact and idempotent';
END $legacy_alternative$;
ROLLBACK;
