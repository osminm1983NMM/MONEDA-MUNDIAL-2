-- PROPOSAL ONLY: private bounded candidate discovery for a future expiry worker.
-- No scheduler, network calls, public RPC or real funds.
BEGIN;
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
COMMIT;
-- Trusted worker: discover candidates; run expire_mwd_wallet_holds_v1 separately
-- for each wallet in its own transaction. Recheck state under wallet lock.
-- A mismatched wallet must alert an operator; do not silently repair it.
-- Discovery is not a claim/lease and multiple workers may see the same candidates.
