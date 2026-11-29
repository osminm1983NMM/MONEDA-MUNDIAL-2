\set ON_ERROR_STOP on
DO $$
DECLARE a uuid:='00000000-0000-4000-8000-000000000001'; b uuid:='00000000-0000-4000-8000-000000000002'; x uuid;y uuid;
BEGIN
 IF current_database()<>'mwd_install_fixture' THEN RAISE EXCEPTION 'Wrong fixture'; END IF;
 x:=mwd_pickup_private.reserve_mwd_demo_v1(a,gen_random_uuid(),1000);
 y:=mwd_pickup_private.reserve_mwd_demo_v1(b,gen_random_uuid(),2000);
 UPDATE mwd_pickup_private.demo_mwd_reservations SET created_at=now()-interval '26 hours',expires_at=now()-interval '2 hours' WHERE id=x;
 UPDATE mwd_pickup_private.demo_mwd_reservations SET created_at=now()-interval '25 hours',expires_at=now()-interval '1 hour' WHERE id=y;
 -- Deliberate synthetic mismatch. A must remain blocked, B must still release.
 UPDATE public.mwd_wallets SET reserved_cents=reserved_cents+1 WHERE user_id=a;
END $$;
