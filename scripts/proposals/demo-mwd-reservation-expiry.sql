-- PROPOSAL ONLY: bounded expiry and reconciliation for DEMO MWD reservations.
-- Run only after reservation core in an isolated test database.
-- This does not install a scheduler, expose an RPC, or enable a payout.
BEGIN;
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
COMMIT;

-- A trusted future worker must select overdue wallet IDs and process ONE wallet per transaction.
-- Use a bounded retry strategy and monitor overdue_count; do not overwrite mismatches automatically.
-- Never treat an overdue but unreleased hold as available until release commits.
