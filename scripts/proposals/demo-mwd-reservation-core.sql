-- PROPOSAL ONLY: isolated DEMO MWD reservations; not an applied migration.
-- Existing USD-labelled pickup simulations are intentionally untouched.
-- No RPC exposure, no provider dispatch, no payout or real funds.
-- Requires review and integration tests before any deployment.
BEGIN;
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
COMMIT;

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
