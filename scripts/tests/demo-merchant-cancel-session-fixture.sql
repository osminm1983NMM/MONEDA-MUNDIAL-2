\set ON_ERROR_STOP on
DO $$ BEGIN IF current_database()<>'mwd_cancel_fixture' THEN RAISE EXCEPTION 'wrong database'; END IF; END $$;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE SCHEMA auth;
CREATE SCHEMA mwd_pickup_private;
CREATE TABLE auth.users(id uuid PRIMARY KEY,is_anonymous boolean NOT NULL DEFAULT false,deleted_at timestamptz,banned_until timestamptz);
CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid REFERENCES auth.users(id),not_after timestamptz);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('fixture.user_id',true),'')::uuid $$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('fixture.jwt',true),'')::jsonb,'{}'::jsonb) $$;
GRANT USAGE ON SCHEMA auth TO authenticated;
CREATE TABLE public.mwd_payment_requests(id uuid PRIMARY KEY,merchant_user_id uuid NOT NULL,status text NOT NULL);
CREATE FUNCTION public.mwd_cancel_payment_request_demo(p_payment_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
declare v_actor uuid := auth.uid(); v_status text;
begin
 if v_actor is null then raise exception 'Debes iniciar sesion'; end if;
 if p_payment_id is null then raise exception 'Solicitud invalida'; end if;
 select status into v_status from public.mwd_payment_requests where id=p_payment_id and merchant_user_id=v_actor for update;
 if not found then raise exception 'Solicitud no disponible'; end if;
 if v_status='paid' then raise exception 'No se puede cancelar un pago realizado'; end if;
 if v_status='pending' then update public.mwd_payment_requests set status='cancelled' where id=p_payment_id; return jsonb_build_object('status','cancelled','payment_id',p_payment_id); end if;
 return jsonb_build_object('status',v_status,'payment_id',p_payment_id);
end $$;
REVOKE ALL ON FUNCTION public.mwd_cancel_payment_request_demo(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.mwd_cancel_payment_request_demo(uuid) TO authenticated;
\ir ../proposals/demo-reservation-session-guard.sql
SELECT set_config('mwd.disposable_fixture','merchant-cancel-20261130',false);
\ir ../proposals/demo-merchant-cancel-session-rehearsal.sql
INSERT INTO auth.users(id) VALUES ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
INSERT INTO auth.sessions(id,user_id) VALUES ('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002');
INSERT INTO public.mwd_payment_requests VALUES
 ('20000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','pending'),
 ('20000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001','pending'),
 ('20000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000001','paid'),
 ('20000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000002','pending');
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000001',false);
SELECT set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000001"}',false);
SET ROLE authenticated;
DO $$ BEGIN
 IF public.mwd_cancel_payment_request_demo('20000000-0000-4000-8000-000000000001')->>'status' IS DISTINCT FROM 'cancelled' THEN RAISE EXCEPTION 'own cancellation failed'; END IF;
 IF public.mwd_cancel_payment_request_demo('20000000-0000-4000-8000-000000000001')->>'status' IS DISTINCT FROM 'cancelled' THEN RAISE EXCEPTION 'idempotent retry failed'; END IF;
 BEGIN PERFORM public.mwd_cancel_payment_request_demo('20000000-0000-4000-8000-000000000004'); RAISE EXCEPTION 'unexpected success'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Solicitud no disponible' THEN RAISE; END IF; END;
 BEGIN PERFORM public.mwd_cancel_payment_request_demo('20000000-0000-4000-8000-000000000003'); RAISE EXCEPTION 'unexpected success'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'No se puede cancelar un pago realizado' THEN RAISE; END IF; END;
END $$;
RESET ROLE;
DELETE FROM auth.sessions WHERE id='10000000-0000-4000-8000-000000000001';
SET ROLE authenticated;
DO $$ BEGIN
 BEGIN PERFORM public.mwd_cancel_payment_request_demo('20000000-0000-4000-8000-000000000002'); RAISE EXCEPTION 'unexpected success'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.mwd_cancel_payment_request_demo('20000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'unexpected replay'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000002"}',false);
DO $$ BEGIN
 BEGIN PERFORM public.mwd_cancel_payment_request_demo('20000000-0000-4000-8000-000000000002'); RAISE EXCEPTION 'unexpected cross-session'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF (SELECT count(*) FROM public.mwd_payment_requests WHERE status='cancelled')<>1 OR (SELECT count(*) FROM public.mwd_payment_requests WHERE status='pending')<>2 OR (SELECT count(*) FROM public.mwd_payment_requests WHERE status='paid')<>1 THEN RAISE EXCEPTION 'unexpected final state'; END IF;
END $$;
\echo PASS merchant cancellation session and ownership rehearsal
