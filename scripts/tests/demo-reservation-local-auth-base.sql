-- Local Supabase integration only, initialized in an ephemeral CI runner.
-- Existing auth schema belongs to the genuine local Auth service.
BEGIN;
CREATE SCHEMA mwd_pickup_private;
CREATE TABLE mwd_pickup_private.local_reservation_fixture_guard (id boolean PRIMARY KEY CHECK(id));
INSERT INTO mwd_pickup_private.local_reservation_fixture_guard VALUES (true);
CREATE TABLE public.mwd_wallets(user_id uuid PRIMARY KEY REFERENCES auth.users(id),balance_cents bigint NOT NULL DEFAULT 10000 CHECK(balance_cents BETWEEN 0 AND 100000000000),account_code text UNIQUE NOT NULL);
ALTER TABLE public.mwd_wallets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mwd_wallets FROM PUBLIC,anon,authenticated;
CREATE TABLE public.mwd_operations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),actor_id uuid NOT NULL,request_id uuid NOT NULL,kind text NOT NULL,source_user_id uuid,destination_user_id uuid,amount_cents bigint NOT NULL,UNIQUE(actor_id,request_id));
ALTER TABLE public.mwd_operations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mwd_operations FROM PUBLIC,anon,authenticated;
CREATE FUNCTION mwd_pickup_private.local_create_fixture_wallet() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
 INSERT INTO public.mwd_wallets(user_id,account_code) VALUES(NEW.id,NEW.id::text);
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION mwd_pickup_private.local_create_fixture_wallet() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER local_create_fixture_wallet AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION mwd_pickup_private.local_create_fixture_wallet();
COMMIT;
