-- Controlled DEMO installation; no client activation and no real money.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
LOCK TABLE public.mwd_wallets IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN
 IF current_database()<>'postgres' OR current_user<>'postgres'
 OR current_setting('server_version_num')::int NOT BETWEEN 170000 AND 179999
 OR md5(pg_get_functiondef(to_regprocedure('public.mwd_contribute_demo(bigint,uuid)'))) IS DISTINCT FROM '62c8cc6b7a453e2c069d875eb6b85df9'
 OR md5(pg_get_functiondef(to_regprocedure('public.mwd_transfer_demo(text,bigint,uuid)'))) IS DISTINCT FROM '9ac30dd2f5613029061e29a3294bd985'
 OR to_regclass('mwd_pickup_private.demo_mwd_reservations') IS NOT NULL
 OR EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='mwd_wallets' AND column_name='reserved_cents')
 THEN RAISE EXCEPTION 'DEMO_INSTALL_PRECONDITION_FAILED'; END IF;
END $$;
CREATE TEMP TABLE reservation_wallet_before ON COMMIT DROP AS SELECT user_id,balance_cents FROM public.mwd_wallets;

-- demo-mwd-reservation-core.sql
-- PROPOSAL ONLY: isolated DEMO MWD reservations; not an applied migration.
-- Existing USD-labelled pickup simulations are intentionally untouched.
-- No RPC exposure, no provider dispatch, no payout or real funds.
-- Requires review and integration tests before any deployment.

ALTER TABLE public.mwd_wallets ADD COLUMN reserved_cents bigint NOT NULL DEFAULT 0;
ALTER TABLE public.mwd_wallets ADD CONSTRAINT mwd_wallet_reserved_within_total
 CHECK (reserved_cents >= 0 AND reserved_cents <= balance_cents);
CREATE TABLE mwd_pickup_private.demo_mwd_reservations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES public.mwd_wallets(user_id) ON DELETE RESTRICT,
 request_id uuid NOT NULL,
 amount_cents bigint NOT NULL CHECK(amount_cents BETWEEN 100 AND 100000),
 currency_code text NOT NULL DEFAULT 'MWD' CHECK(currency_code='MWD'),
 status text NOT NULL DEFAULT 'held' CHECK(status IN ('held','cancelled','expired')),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 expires_at timestamptz NOT NULL,
 released_at timestamptz,
 UNIQUE(user_id,request_id),
 CHECK(expires_at>created_at),
 CHECK((status='held' AND released_at IS NULL) OR (status<>'held' AND released_at IS NOT NULL))
);
ALTER TABLE mwd_pickup_private.demo_mwd_reservations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON mwd_pickup_private.demo_mwd_reservations FROM PUBLIC, anon, authenticated;
-- Only a trusted internal caller can invoke these SECURITY INVOKER helpers.
-- The future authenticated RPC must derive user_id from auth.uid(), never client input.
-- All reserve/release operations lock the wallet FIRST to serialize with debits.
CREATE FUNCTION mwd_pickup_private.reserve_mwd_demo_v1(p_user uuid,p_request uuid,p_amount bigint)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $fn$
DECLARE w public.mwd_wallets%ROWTYPE; r mwd_pickup_private.demo_mwd_reservations%ROWTYPE; v_id uuid; v_now timestamptz;
BEGIN
 IF p_user IS NULL OR p_request IS NULL OR p_amount IS NULL OR p_amount NOT BETWEEN 100 AND 100000 THEN
  RAISE EXCEPTION 'Invalid DEMO reservation' USING ERRCODE='22023';
 END IF;
 SELECT * INTO STRICT w FROM public.mwd_wallets WHERE user_id=p_user FOR UPDATE;
 SELECT * INTO r FROM mwd_pickup_private.demo_mwd_reservations WHERE user_id=p_user AND request_id=p_request;
 IF FOUND THEN
  IF r.amount_cents<>p_amount THEN RAISE EXCEPTION 'Request ID reused with different amount' USING ERRCODE='22023'; END IF;
  RETURN r.id;
 END IF;
 -- A new hold must never perpetuate an existing accounting discrepancy.
 IF w.reserved_cents IS DISTINCT FROM (SELECT coalesce(sum(amount_cents),0) FROM mwd_pickup_private.demo_mwd_reservations WHERE user_id=p_user AND status='held') THEN
  RAISE EXCEPTION 'Reservation reconciliation required' USING ERRCODE='23514';
 END IF;
 IF w.balance_cents-w.reserved_cents<p_amount THEN
  RAISE EXCEPTION 'Insufficient available DEMO balance' USING ERRCODE='22023';
 END IF;
 v_now:=clock_timestamp();
 INSERT INTO mwd_pickup_private.demo_mwd_reservations(user_id,request_id,amount_cents,created_at,expires_at)
 VALUES(p_user,p_request,p_amount,v_now,v_now+interval '24 hours') RETURNING id INTO v_id;
 UPDATE public.mwd_wallets SET reserved_cents=reserved_cents+p_amount WHERE user_id=p_user;
 RETURN v_id;
END $fn$;
CREATE FUNCTION mwd_pickup_private.release_mwd_demo_v1(p_user uuid,p_id uuid,p_reason text)
RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $fn$
DECLARE r mwd_pickup_private.demo_mwd_reservations%ROWTYPE; v_reserved bigint;
BEGIN
 IF p_user IS NULL OR p_id IS NULL OR p_reason IS NULL OR p_reason NOT IN ('cancelled','expired') THEN
  RAISE EXCEPTION 'Invalid release request' USING ERRCODE='22023';
 END IF;
 SELECT reserved_cents INTO v_reserved FROM public.mwd_wallets WHERE user_id=p_user FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Reservation not available' USING ERRCODE='22023'; END IF;
 SELECT * INTO r FROM mwd_pickup_private.demo_mwd_reservations WHERE id=p_id AND user_id=p_user FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Reservation not available' USING ERRCODE='22023'; END IF;
 IF r.status<>'held' THEN RETURN r.status; END IF;
 -- Preserve the original mismatch for reconciliation; do not release against it.
 IF v_reserved IS DISTINCT FROM (SELECT coalesce(sum(amount_cents),0) FROM mwd_pickup_private.demo_mwd_reservations WHERE user_id=p_user AND status='held') THEN
  RAISE EXCEPTION 'Reservation reconciliation required' USING ERRCODE='23514';
 END IF;
 IF p_reason='expired' AND r.expires_at>clock_timestamp() THEN
  RAISE EXCEPTION 'Reservation not expired' USING ERRCODE='22023';
 END IF;
 UPDATE public.mwd_wallets SET reserved_cents=reserved_cents-r.amount_cents WHERE user_id=p_user;
 UPDATE mwd_pickup_private.demo_mwd_reservations SET status=p_reason,released_at=clock_timestamp() WHERE id=r.id;
 RETURN p_reason;
END $fn$;
REVOKE ALL ON FUNCTION mwd_pickup_private.reserve_mwd_demo_v1(uuid,uuid,bigint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION mwd_pickup_private.release_mwd_demo_v1(uuid,uuid,text) FROM PUBLIC, anon, authenticated;

-- Integration gates (not implemented by this proposal):
-- 1. All existing debits must explicitly check available balance (balance_cents-reserved_cents).
--    The new CHECK is a defense in depth, not a replacement for explicit checks.
-- 2. UI must distinguish total, available and reserved MWD.
-- 3. New funded order creation/cancellation must share a transaction with reserve/release.
-- 4. Expiry worker must release expired holds, and reconcile aggregate holds against reserved_cents.
-- 5. No payout/settlement path may consume holds before ledger and state-machine integration.
-- 6. Test parallel reserves vs transfer/contribution/merchant debit, duplicate requests,
--    wrong owner, premature expiry, repeated release, failure rollback and no client execution.
-- 7. Define retention/deletion workflow; RESTRICT intentionally blocks silent removal of holds.


-- demo-mwd-reservation-debits.sql
-- PROPOSAL ONLY. Based on live DEMO function definitions reviewed 2026-11-28.
-- Install only AFTER demo-mwd-reservation-core.sql, in disposable integration tests first.
-- Preserve balance_cents response as TOTAL for backward compatibility.
-- Android must display available=balance_cents-reserved_cents before funded orders are enabled.
-- Merchant payments delegate to mwd_transfer_demo; test their rollback separately.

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
  if v_actor is null then
    raise exception 'Debes iniciar sesion';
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
  if v_actor is null then
    raise exception 'Debes iniciar sesion';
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
REVOKE EXECUTE ON FUNCTION public.mwd_transfer_demo(text,bigint,uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.mwd_contribute_demo(bigint,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mwd_transfer_demo(text,bigint,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mwd_contribute_demo(bigint,uuid) TO authenticated;

-- Required before deployment: authenticated transfer/contribution/merchant tests,
-- duplicate request replay, competing hold/debit, cross-user rejection,
-- ledger reconciliation and rollback. No funds or provider dispatch enabled here.


-- demo-mwd-reservation-expiry.sql
-- PROPOSAL ONLY: bounded expiry and reconciliation for DEMO MWD reservations.
-- Run only after reservation core in an isolated test database.
-- This does not install a scheduler, expose an RPC, or enable a payout.

CREATE INDEX demo_mwd_held_expiry_idx ON mwd_pickup_private.demo_mwd_reservations(user_id,expires_at,id) WHERE status='held';
CREATE FUNCTION mwd_pickup_private.expire_mwd_wallet_holds_v1(p_user uuid,p_limit integer DEFAULT 50)
RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $fn$
DECLARE r record; v_reserved bigint; v_sum numeric; v_count integer:=0; v_cutoff timestamptz;
BEGIN
 IF p_user IS NULL OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 THEN
  RAISE EXCEPTION 'Invalid expiry batch' USING ERRCODE='22023';
 END IF;
 -- Same wallet-first lock order as reserve/release/debit.
 SELECT reserved_cents INTO STRICT v_reserved FROM public.mwd_wallets WHERE user_id=p_user FOR UPDATE;
 SELECT coalesce(sum(amount_cents),0) INTO v_sum FROM mwd_pickup_private.demo_mwd_reservations WHERE user_id=p_user AND status='held';
 IF v_reserved IS DISTINCT FROM v_sum THEN
  RAISE EXCEPTION 'Reservation reconciliation required' USING ERRCODE='23514';
 END IF;
 v_cutoff:=clock_timestamp();
 FOR r IN SELECT id FROM mwd_pickup_private.demo_mwd_reservations
  WHERE user_id=p_user AND status='held' AND expires_at<=v_cutoff
  ORDER BY expires_at,id LIMIT p_limit
 LOOP
  IF mwd_pickup_private.release_mwd_demo_v1(p_user,r.id,'expired') IS DISTINCT FROM 'expired' THEN
   RAISE EXCEPTION 'Unexpected reservation state';
  END IF;
  v_count:=v_count+1;
 END LOOP;
 RETURN v_count;
END $fn$;
REVOKE ALL ON FUNCTION mwd_pickup_private.expire_mwd_wallet_holds_v1(uuid,integer) FROM PUBLIC, anon, authenticated;

CREATE VIEW mwd_pickup_private.demo_mwd_reservation_reconciliation_v1
WITH (security_invoker=true) AS
SELECT w.user_id,w.balance_cents,w.reserved_cents,
 w.balance_cents-w.reserved_cents AS available_cents,
 coalesce(r.held_cents,0) AS journal_held_cents,
 coalesce(r.overdue_count,0) AS overdue_count,
 CASE WHEN w.reserved_cents IS DISTINCT FROM coalesce(r.held_cents,0) THEN 'MISMATCH'
 WHEN w.balance_cents<w.reserved_cents OR w.reserved_cents<0 THEN 'INVALID_BALANCE'
 ELSE 'OK' END AS reconciliation_status
FROM public.mwd_wallets w
LEFT JOIN (
 SELECT user_id,sum(amount_cents) FILTER (WHERE status='held') AS held_cents,
 count(*) FILTER (WHERE status='held' AND expires_at<=statement_timestamp()) AS overdue_count
 FROM mwd_pickup_private.demo_mwd_reservations GROUP BY user_id
) r ON r.user_id=w.user_id;
REVOKE ALL ON mwd_pickup_private.demo_mwd_reservation_reconciliation_v1 FROM PUBLIC, anon, authenticated;

-- A trusted future worker must select overdue wallet IDs and process ONE wallet per transaction.
-- Use a bounded retry strategy and monitor overdue_count; do not overwrite mismatches automatically.
-- Never treat an overdue but unreleased hold as available until release commits.


-- demo-reservation-expiry-discovery.sql
-- PROPOSAL ONLY: private bounded candidate discovery for a future expiry worker.
-- No scheduler, network calls, public RPC or real funds.

CREATE INDEX demo_mwd_overdue_discovery_idx ON mwd_pickup_private.demo_mwd_reservations(expires_at,user_id) WHERE status='held';
CREATE FUNCTION mwd_pickup_private.find_overdue_mwd_wallets_v1(p_limit integer DEFAULT 50)
RETURNS TABLE(wallet_user_id uuid,oldest_expiry timestamptz) LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path TO '' AS $fn$
BEGIN
 IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 THEN
  RAISE EXCEPTION 'Invalid discovery limit' USING ERRCODE='22023';
 END IF;
 RETURN QUERY SELECT r.user_id,min(r.expires_at)
 FROM mwd_pickup_private.demo_mwd_reservations r
 WHERE r.status='held' AND r.expires_at<=statement_timestamp()
 GROUP BY r.user_id ORDER BY min(r.expires_at),r.user_id LIMIT p_limit;
END $fn$;
REVOKE ALL ON FUNCTION mwd_pickup_private.find_overdue_mwd_wallets_v1(integer) FROM PUBLIC, anon, authenticated;

-- Trusted worker: discover candidates; run expire_mwd_wallet_holds_v1 separately
-- for each wallet in its own transaction. Recheck state under wallet lock.
-- A mismatched wallet must alert an operator; do not silently repair it.
-- Discovery is not a claim/lease and multiple workers may see the same candidates.


-- demo-mwd-reservation-api.sql
-- PROPOSAL ONLY: DEMO reservation API for authenticated wallet owners.
-- Requires reservation core and debit integration. No creation, settlement, provider or real-money API.
-- Test in disposable PostgreSQL and hosted Auth before deployment.

CREATE FUNCTION public.mwd_demo_reservation_wallet_v1()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE u uuid:=auth.uid(); w public.mwd_wallets%ROWTYPE;
BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Debes iniciar sesion' USING ERRCODE='42501'; END IF;
 SELECT * INTO w FROM public.mwd_wallets WHERE user_id=u;
 IF NOT FOUND THEN RAISE EXCEPTION 'Cuenta de prueba no disponible'; END IF;
 RETURN jsonb_build_object('currency','MWD','demoOnly',true,'realPaymentsEnabled',false,
 'total_cents',w.balance_cents,'reserved_cents',w.reserved_cents,'available_cents',w.balance_cents-w.reserved_cents);
END $fn$;
CREATE FUNCTION public.mwd_demo_reservation_list_v1(p_limit integer DEFAULT 50,p_before_at timestamptz DEFAULT NULL,p_before_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE u uuid:=auth.uid(); result jsonb;
BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Debes iniciar sesion' USING ERRCODE='42501'; END IF;
 IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 OR ((p_before_at IS NULL)<>(p_before_id IS NULL)) THEN
  RAISE EXCEPTION 'Invalid reservation page' USING ERRCODE='22023';
 END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC,x.id DESC),'[]'::jsonb) INTO result
 FROM (SELECT id,amount_cents,currency_code,status,created_at,expires_at,released_at
 FROM mwd_pickup_private.demo_mwd_reservations
 WHERE user_id=u AND (p_before_at IS NULL OR (created_at,id)<(p_before_at,p_before_id))
 ORDER BY created_at DESC,id DESC LIMIT p_limit) x;
 RETURN jsonb_build_object('demoOnly',true,'realPaymentsEnabled',false,'items',result);
END $fn$;
CREATE FUNCTION public.mwd_demo_reservation_cancel_v1(p_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE u uuid:=auth.uid(); s text;
BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Debes iniciar sesion' USING ERRCODE='42501'; END IF;
 IF p_id IS NULL THEN RAISE EXCEPTION 'Invalid reservation' USING ERRCODE='22023'; END IF;
 s:=mwd_pickup_private.release_mwd_demo_v1(u,p_id,'cancelled');
 RETURN jsonb_build_object('id',p_id,'status',s,'demoOnly',true,'realPaymentsEnabled',false);
END $fn$;
REVOKE ALL ON FUNCTION public.mwd_demo_reservation_wallet_v1() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.mwd_demo_reservation_list_v1(integer,timestamptz,uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.mwd_demo_reservation_cancel_v1(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mwd_demo_reservation_wallet_v1() TO authenticated;
GRANT EXECUTE ON FUNCTION public.mwd_demo_reservation_list_v1(integer,timestamptz,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mwd_demo_reservation_cancel_v1(uuid) TO authenticated;

-- Before deployment: real JWT/session revocation tests, anonymous-sign-in policy,
-- auth role grants, rate limits, Android data validation, audit/advisors.
-- Only the existing DEMO ownership model is used here; no claim of live session revocation.


-- demo-mwd-reservation-create.sql
-- PROPOSAL ONLY: create a synthetic MWD hold, NOT a cash withdrawal or payout.
-- Requires reservation core, debit guards, reconciliation and owner API.
-- Do not deploy until session security and hosted integration are validated.

CREATE FUNCTION public.mwd_demo_reservation_create_v1(p_request uuid,p_amount_cents bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE u uuid:=auth.uid(); w public.mwd_wallets%ROWTYPE;
 r mwd_pickup_private.demo_mwd_reservations%ROWTYPE; v_id uuid; v_now timestamptz;
BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Debes iniciar sesion' USING ERRCODE='42501'; END IF;
 IF p_request IS NULL OR p_amount_cents IS NULL OR p_amount_cents NOT BETWEEN 100 AND 100000 THEN
  RAISE EXCEPTION 'Invalid DEMO reservation' USING ERRCODE='22023';
 END IF;
 SELECT * INTO w FROM public.mwd_wallets WHERE user_id=u FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Cuenta de prueba no disponible'; END IF;
 SELECT * INTO r FROM mwd_pickup_private.demo_mwd_reservations WHERE user_id=u AND request_id=p_request;
 IF FOUND THEN
  IF r.amount_cents<>p_amount_cents THEN RAISE EXCEPTION 'Request ID reused with different amount' USING ERRCODE='22023'; END IF;
 ELSE
  IF w.reserved_cents IS DISTINCT FROM (SELECT coalesce(sum(amount_cents),0) FROM mwd_pickup_private.demo_mwd_reservations WHERE user_id=u AND status='held') THEN
   RAISE EXCEPTION 'Reservation reconciliation required' USING ERRCODE='23514';
  END IF;
  v_now:=clock_timestamp();
  IF (SELECT count(*) FROM mwd_pickup_private.demo_mwd_reservations WHERE user_id=u AND created_at>v_now-interval '1 hour')>=5
  OR (SELECT count(*) FROM mwd_pickup_private.demo_mwd_reservations WHERE user_id=u AND status='held')>=5 THEN
   RAISE EXCEPTION 'DEMO reservation limit reached' USING ERRCODE='22023';
  END IF;
  v_id:=mwd_pickup_private.reserve_mwd_demo_v1(u,p_request,p_amount_cents);
  SELECT * INTO STRICT r FROM mwd_pickup_private.demo_mwd_reservations WHERE id=v_id AND user_id=u;
 END IF;
 RETURN jsonb_build_object('id',r.id,'status',r.status,'amount_cents',r.amount_cents,
 'currency','MWD','expires_at',r.expires_at,'demoOnly',true,'canPayOut',false,'realPaymentsEnabled',false);
END $fn$;
REVOKE ALL ON FUNCTION public.mwd_demo_reservation_create_v1(uuid,bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mwd_demo_reservation_create_v1(uuid,bigint) TO authenticated;

-- A separate, explicitly synthetic funded-order flow must bind the hold to a route/order.
-- No dispatch, redemption, exchange, settlement, or payout is implemented by this endpoint.
-- Proposed limits: five new holds/hour and five outstanding holds per wallet.
-- No automatic reissue of a cancelled or expired request ID.


-- demo-reservation-session-guard.sql
-- PROPOSAL ONLY: session guard for new DEMO reservation RPCs.
-- Supabase Auth validates JWT signature before PostgREST invocation.
-- This additional check rejects a missing, expired or deleted session row.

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

-- Must be called inside each privileged reservation RPC before any reads or writes.
-- This guard alone does not change any existing endpoint.
-- Real logout/revocation, JWT verification, configured timeout and concurrent
-- revocation during an already-running transaction require hosted integration tests.


-- demo-reservation-session-enforcement.sql
-- PROPOSAL ONLY: install after reservation API, creation and live-session guard.
-- Existing grants and ownership are retained by CREATE OR REPLACE.

CREATE OR REPLACE FUNCTION public.mwd_demo_reservation_wallet_v1()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE u uuid:=auth.uid(); w public.mwd_wallets%ROWTYPE;
BEGIN
 IF u IS NULL OR NOT mwd_pickup_private.has_live_reservation_session_v1() THEN RAISE EXCEPTION 'Sesion de prueba no vigente' USING ERRCODE='42501'; END IF;
 SELECT * INTO w FROM public.mwd_wallets WHERE user_id=u;
 IF NOT FOUND THEN RAISE EXCEPTION 'Cuenta de prueba no disponible'; END IF;
 RETURN jsonb_build_object('currency','MWD','demoOnly',true,'realPaymentsEnabled',false,
 'total_cents',w.balance_cents,'reserved_cents',w.reserved_cents,'available_cents',w.balance_cents-w.reserved_cents);
END $fn$;

CREATE OR REPLACE FUNCTION public.mwd_demo_reservation_list_v1(p_limit integer DEFAULT 50,p_before_at timestamptz DEFAULT NULL,p_before_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE u uuid:=auth.uid(); result jsonb;
BEGIN
 IF u IS NULL OR NOT mwd_pickup_private.has_live_reservation_session_v1() THEN RAISE EXCEPTION 'Sesion de prueba no vigente' USING ERRCODE='42501'; END IF;
 IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 OR ((p_before_at IS NULL)<>(p_before_id IS NULL)) THEN
  RAISE EXCEPTION 'Invalid reservation page' USING ERRCODE='22023';
 END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC,x.id DESC),'[]'::jsonb) INTO result
 FROM (SELECT id,amount_cents,currency_code,status,created_at,expires_at,released_at
 FROM mwd_pickup_private.demo_mwd_reservations
 WHERE user_id=u AND (p_before_at IS NULL OR (created_at,id)<(p_before_at,p_before_id))
 ORDER BY created_at DESC,id DESC LIMIT p_limit) x;
 RETURN jsonb_build_object('demoOnly',true,'realPaymentsEnabled',false,'items',result);
END $fn$;

CREATE OR REPLACE FUNCTION public.mwd_demo_reservation_cancel_v1(p_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE u uuid:=auth.uid(); s text;
BEGIN
 IF u IS NULL OR NOT mwd_pickup_private.has_live_reservation_session_v1() THEN RAISE EXCEPTION 'Sesion de prueba no vigente' USING ERRCODE='42501'; END IF;
 IF p_id IS NULL THEN RAISE EXCEPTION 'Invalid reservation' USING ERRCODE='22023'; END IF;
 s:=mwd_pickup_private.release_mwd_demo_v1(u,p_id,'cancelled');
 RETURN jsonb_build_object('id',p_id,'status',s,'demoOnly',true,'realPaymentsEnabled',false);
END $fn$;

CREATE OR REPLACE FUNCTION public.mwd_demo_reservation_create_v1(p_request uuid,p_amount_cents bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE u uuid:=auth.uid(); w public.mwd_wallets%ROWTYPE;
 r mwd_pickup_private.demo_mwd_reservations%ROWTYPE; v_id uuid; v_now timestamptz;
BEGIN
 IF u IS NULL OR NOT mwd_pickup_private.has_live_reservation_session_v1() THEN RAISE EXCEPTION 'Sesion de prueba no vigente' USING ERRCODE='42501'; END IF;
 IF p_request IS NULL OR p_amount_cents IS NULL OR p_amount_cents NOT BETWEEN 100 AND 100000 THEN
  RAISE EXCEPTION 'Invalid DEMO reservation' USING ERRCODE='22023';
 END IF;
 SELECT * INTO w FROM public.mwd_wallets WHERE user_id=u FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Cuenta de prueba no disponible'; END IF;
 SELECT * INTO r FROM mwd_pickup_private.demo_mwd_reservations WHERE user_id=u AND request_id=p_request;
 IF FOUND THEN
  IF r.amount_cents<>p_amount_cents THEN RAISE EXCEPTION 'Request ID reused with different amount' USING ERRCODE='22023'; END IF;
 ELSE
  IF w.reserved_cents IS DISTINCT FROM (SELECT coalesce(sum(amount_cents),0) FROM mwd_pickup_private.demo_mwd_reservations WHERE user_id=u AND status='held') THEN
   RAISE EXCEPTION 'Reservation reconciliation required' USING ERRCODE='23514';
  END IF;
  v_now:=clock_timestamp();
  IF (SELECT count(*) FROM mwd_pickup_private.demo_mwd_reservations WHERE user_id=u AND created_at>v_now-interval '1 hour')>=5
  OR (SELECT count(*) FROM mwd_pickup_private.demo_mwd_reservations WHERE user_id=u AND status='held')>=5 THEN
   RAISE EXCEPTION 'DEMO reservation limit reached' USING ERRCODE='22023';
  END IF;
  v_id:=mwd_pickup_private.reserve_mwd_demo_v1(u,p_request,p_amount_cents);
  SELECT * INTO STRICT r FROM mwd_pickup_private.demo_mwd_reservations WHERE id=v_id AND user_id=u;
 END IF;
 RETURN jsonb_build_object('id',r.id,'status',r.status,'amount_cents',r.amount_cents,
 'currency','MWD','expires_at',r.expires_at,'demoOnly',true,'canPayOut',false,'realPaymentsEnabled',false);
END $fn$;


REVOKE ALL ON FUNCTION public.mwd_demo_reservation_wallet_v1() FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.mwd_demo_reservation_list_v1(integer,timestamptz,uuid) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.mwd_demo_reservation_cancel_v1(uuid) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.mwd_demo_reservation_create_v1(uuid,bigint) FROM PUBLIC,anon,authenticated,service_role;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.mwd_wallets w FULL JOIN pg_temp.reservation_wallet_before b USING(user_id) WHERE w.user_id IS NULL OR b.user_id IS NULL OR w.balance_cents IS DISTINCT FROM b.balance_cents OR w.reserved_cents<>0)
 OR EXISTS(SELECT 1 FROM mwd_pickup_private.demo_mwd_reservations)
 OR EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname LIKE 'mwd_demo_reservation_%_v1' AND (has_function_privilege('anon',p.oid,'EXECUTE') OR has_function_privilege('authenticated',p.oid,'EXECUTE') OR has_function_privilege('service_role',p.oid,'EXECUTE')))
 THEN RAISE EXCEPTION 'DEMO_INSTALL_POSTCONDITION_FAILED'; END IF;
END $$;
COMMIT;
