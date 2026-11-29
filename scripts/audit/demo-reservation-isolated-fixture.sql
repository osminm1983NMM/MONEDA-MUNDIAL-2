-- Isolated fixture of the DEMO reservation core (source definitions captured 2026-11-28).
-- All objects and rows are temporary and deliberately rolled back.
-- Only schema qualifiers are changed in the captured functions.
DO $test$
DECLARE u uuid:='10000000-0000-4000-8000-000000000001'; other uuid:='10000000-0000-4000-8000-000000000002'; req uuid:='20000000-0000-4000-8000-000000000001'; rid uuid; rid2 uuid; held bigint; state text; total bigint; passed integer:=0;
BEGIN
 BEGIN
 CREATE TEMP TABLE mwd_wallets(user_id uuid PRIMARY KEY,balance_cents bigint NOT NULL,reserved_cents bigint NOT NULL DEFAULT 0,CHECK(reserved_cents BETWEEN 0 AND balance_cents)) ON COMMIT DROP;
 CREATE TEMP TABLE demo_mwd_reservations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL REFERENCES pg_temp.mwd_wallets(user_id),request_id uuid NOT NULL,amount_cents bigint NOT NULL CHECK(amount_cents BETWEEN 100 AND 100000),status text NOT NULL DEFAULT 'held' CHECK(status IN ('held','cancelled','expired')),created_at timestamptz NOT NULL,expires_at timestamptz NOT NULL,released_at timestamptz,UNIQUE(user_id,request_id),CHECK(expires_at>created_at),CHECK((status='held')=(released_at IS NULL))) ON COMMIT DROP;
 CREATE OR REPLACE FUNCTION pg_temp.release_mwd_demo_v1(p_user uuid, p_id uuid, p_reason text)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE r pg_temp.demo_mwd_reservations%ROWTYPE;
BEGIN
 IF p_user IS NULL OR p_id IS NULL OR p_reason IS NULL OR p_reason NOT IN ('cancelled','expired') THEN
  RAISE EXCEPTION 'Invalid release request' USING ERRCODE='22023';
 END IF;
 PERFORM 1 FROM pg_temp.mwd_wallets WHERE user_id=p_user FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Reservation not available' USING ERRCODE='22023'; END IF;
 SELECT * INTO r FROM pg_temp.demo_mwd_reservations WHERE id=p_id AND user_id=p_user FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Reservation not available' USING ERRCODE='22023'; END IF;
 IF r.status<>'held' THEN RETURN r.status; END IF;
 IF p_reason='expired' AND r.expires_at>clock_timestamp() THEN
  RAISE EXCEPTION 'Reservation not expired' USING ERRCODE='22023';
 END IF;
 UPDATE pg_temp.mwd_wallets SET reserved_cents=reserved_cents-r.amount_cents WHERE user_id=p_user;
 UPDATE pg_temp.demo_mwd_reservations SET status=p_reason,released_at=clock_timestamp() WHERE id=r.id;
 RETURN p_reason;
END $function$
;
CREATE OR REPLACE FUNCTION pg_temp.reserve_mwd_demo_v1(p_user uuid, p_request uuid, p_amount bigint)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE w pg_temp.mwd_wallets%ROWTYPE; r pg_temp.demo_mwd_reservations%ROWTYPE; v_id uuid; v_now timestamptz;
BEGIN
 IF p_user IS NULL OR p_request IS NULL OR p_amount IS NULL OR p_amount NOT BETWEEN 100 AND 100000 THEN
  RAISE EXCEPTION 'Invalid DEMO reservation' USING ERRCODE='22023';
 END IF;
 SELECT * INTO STRICT w FROM pg_temp.mwd_wallets WHERE user_id=p_user FOR UPDATE;
 SELECT * INTO r FROM pg_temp.demo_mwd_reservations WHERE user_id=p_user AND request_id=p_request;
 IF FOUND THEN
  IF r.amount_cents<>p_amount THEN RAISE EXCEPTION 'Request ID reused with different amount' USING ERRCODE='22023'; END IF;
  RETURN r.id;
 END IF;
 IF w.balance_cents-w.reserved_cents<p_amount THEN
  RAISE EXCEPTION 'Insufficient available DEMO balance' USING ERRCODE='22023';
 END IF;
 v_now:=clock_timestamp();
 INSERT INTO pg_temp.demo_mwd_reservations(user_id,request_id,amount_cents,created_at,expires_at)
 VALUES(p_user,p_request,p_amount,v_now,v_now+interval '24 hours') RETURNING id INTO v_id;
 UPDATE pg_temp.mwd_wallets SET reserved_cents=reserved_cents+p_amount WHERE user_id=p_user;
 RETURN v_id;
END $function$
;
 INSERT INTO pg_temp.mwd_wallets VALUES(u,10000,0),(other,10000,0);
 rid:=pg_temp.reserve_mwd_demo_v1(u,req,3000);
 SELECT balance_cents,reserved_cents INTO total,held FROM pg_temp.mwd_wallets WHERE user_id=u;
 IF total<>10000 OR held<>3000 THEN RAISE EXCEPTION 'reserve mismatch'; END IF; passed:=passed+1;
 rid2:=pg_temp.reserve_mwd_demo_v1(u,req,3000);
 IF rid2 IS DISTINCT FROM rid OR (SELECT reserved_cents FROM pg_temp.mwd_wallets WHERE user_id=u)<>3000 OR (SELECT count(*) FROM pg_temp.demo_mwd_reservations)<>1 THEN RAISE EXCEPTION 'retry mismatch'; END IF; passed:=passed+1;
 BEGIN PERFORM pg_temp.reserve_mwd_demo_v1(u,req,3100); RAISE EXCEPTION 'changed amount accepted'; EXCEPTION WHEN SQLSTATE '22023' THEN NULL; END; passed:=passed+1;
 BEGIN PERFORM pg_temp.reserve_mwd_demo_v1(u,gen_random_uuid(),8000); RAISE EXCEPTION 'overspending accepted'; EXCEPTION WHEN SQLSTATE '22023' THEN NULL; END; passed:=passed+1;
 BEGIN PERFORM pg_temp.release_mwd_demo_v1(other,rid,'cancelled'); RAISE EXCEPTION 'other owner accepted'; EXCEPTION WHEN SQLSTATE '22023' THEN NULL; END; passed:=passed+1;
 BEGIN PERFORM pg_temp.release_mwd_demo_v1(u,rid,'expired'); RAISE EXCEPTION 'premature expiry accepted'; EXCEPTION WHEN SQLSTATE '22023' THEN NULL; END; passed:=passed+1;
 state:=pg_temp.release_mwd_demo_v1(u,rid,'cancelled');
 IF state IS DISTINCT FROM 'cancelled' OR (SELECT reserved_cents FROM pg_temp.mwd_wallets WHERE user_id=u)<>0 OR (SELECT balance_cents FROM pg_temp.mwd_wallets WHERE user_id=u)<>10000 THEN RAISE EXCEPTION 'cancel mismatch'; END IF; passed:=passed+1;
 state:=pg_temp.release_mwd_demo_v1(u,rid,'cancelled');
 IF state IS DISTINCT FROM 'cancelled' OR (SELECT reserved_cents FROM pg_temp.mwd_wallets WHERE user_id=u)<>0 THEN RAISE EXCEPTION 'cancel replay mismatch'; END IF; passed:=passed+1;
 rid2:=pg_temp.reserve_mwd_demo_v1(u,req,3000);
 IF rid2 IS DISTINCT FROM rid OR (SELECT reserved_cents FROM pg_temp.mwd_wallets WHERE user_id=u)<>0 THEN RAISE EXCEPTION 'terminal replay reopened'; END IF; passed:=passed+1;
 rid2:=pg_temp.reserve_mwd_demo_v1(u,gen_random_uuid(),2000);
 UPDATE pg_temp.demo_mwd_reservations SET created_at=clock_timestamp()-interval '25 hours',expires_at=clock_timestamp()-interval '1 hour' WHERE id=rid2;
 state:=pg_temp.release_mwd_demo_v1(u,rid2,'expired');
 IF state IS DISTINCT FROM 'expired' OR (SELECT reserved_cents FROM pg_temp.mwd_wallets WHERE user_id=u)<>0 OR (SELECT balance_cents FROM pg_temp.mwd_wallets WHERE user_id=u)<>10000 THEN RAISE EXCEPTION 'expiry mismatch'; END IF; passed:=passed+1;
 IF passed<>10 THEN RAISE EXCEPTION 'incomplete test'; END IF;
 RAISE SQLSTATE 'ZX001' USING MESSAGE='fixture rollback';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN
 IF passed<>10 THEN RAISE EXCEPTION 'incomplete rollback'; END IF;
 END;
 PERFORM set_config('mwd.test_reservation_result',passed::text,true);
END $test$;
SELECT current_setting('mwd.test_reservation_result',true) AS isolated_checks_passed,
 to_regclass('pg_temp.mwd_wallets') IS NULL AS fixture_removed,
 to_regclass('pg_temp.demo_mwd_reservations') IS NULL AS reservations_removed;
