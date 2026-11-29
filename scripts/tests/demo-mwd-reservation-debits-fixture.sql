\set ON_ERROR_STOP on
-- Run only after the disposable reservation fixture, never on hosted Supabase.
DO $$
BEGIN
 IF current_database() <> 'mwd_fixture' OR to_regclass('public.mwd_operations') IS NOT NULL
 OR (SELECT count(*) FROM public.mwd_wallets)<>4 THEN RAISE EXCEPTION 'Unexpected fixture'; END IF;
END $$;
ALTER TABLE public.mwd_wallets ADD COLUMN account_code text UNIQUE;
UPDATE public.mwd_wallets SET account_code='TEST-'||right(user_id::text,1);
ALTER TABLE public.mwd_wallets ALTER COLUMN account_code SET NOT NULL;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT nullif(current_setting('fixture.user_id',true),'')::uuid
$$;
GRANT USAGE ON SCHEMA auth TO authenticated;
CREATE TABLE public.mwd_operations(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor_id uuid NOT NULL, request_id uuid NOT NULL,
 kind text NOT NULL,source_user_id uuid,destination_user_id uuid,amount_cents bigint NOT NULL,
 UNIQUE(actor_id,request_id));
CREATE TABLE public.mwd_payment_requests(
 id uuid PRIMARY KEY,merchant_user_id uuid NOT NULL,currency_code text NOT NULL,
 status text NOT NULL,amount_cents bigint NOT NULL);
ALTER TABLE public.mwd_operations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mwd_payment_requests ENABLE ROW LEVEL SECURITY;
\ir ../proposals/demo-mwd-reservation-debits.sql
-- Copy of the existing merchant delegation reviewed in the prior audit.
CREATE FUNCTION public.mwd_pay_merchant_demo(p_payment_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
declare v_actor uuid := auth.uid(); v_request public.mwd_payment_requests%rowtype; v_code text; v_result jsonb;
begin
 if v_actor is null then raise exception 'Debes iniciar sesion'; end if;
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
end $$;
REVOKE EXECUTE ON FUNCTION public.mwd_pay_merchant_demo(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mwd_pay_merchant_demo(uuid) TO authenticated;
SELECT mwd_pickup_private.reserve_mwd_demo_v1('00000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001',6000);
INSERT INTO public.mwd_payment_requests VALUES
 ('40000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','MWD','pending',4001),
 ('40000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002','MWD','pending',1000);
SET ROLE authenticated;
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000001',false);
DO $$
DECLARE t uuid:='50000000-0000-4000-8000-000000000001'; c uuid:='50000000-0000-4000-8000-000000000002';
 p uuid:='40000000-0000-4000-8000-000000000002';
BEGIN
 BEGIN
  PERFORM public.mwd_transfer_demo('TEST-2',4001,gen_random_uuid());
  RAISE EXCEPTION 'Unexpected success';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Saldo ficticio disponible insuficiente' THEN RAISE; END IF; END;
 BEGIN
  PERFORM public.mwd_contribute_demo(4001,gen_random_uuid());
  RAISE EXCEPTION 'Unexpected success';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Saldo ficticio disponible insuficiente' THEN RAISE; END IF; END;
 BEGIN
  PERFORM public.mwd_pay_merchant_demo('40000000-0000-4000-8000-000000000001');
  RAISE EXCEPTION 'Unexpected success';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Saldo ficticio disponible insuficiente' THEN RAISE; END IF; END;
 IF (public.mwd_transfer_demo('TEST-2',2000,t)->>'status') IS DISTINCT FROM 'ok' THEN RAISE EXCEPTION 'Transfer failed'; END IF;
 IF (public.mwd_contribute_demo(1000,c)->>'status') IS DISTINCT FROM 'ok' THEN RAISE EXCEPTION 'Contribution failed'; END IF;
 IF (public.mwd_pay_merchant_demo(p)->>'status') IS DISTINCT FROM 'ok' THEN RAISE EXCEPTION 'Merchant payment failed'; END IF;
 IF (public.mwd_transfer_demo('TEST-2',2000,t)->>'status') IS DISTINCT FROM 'already_processed' THEN RAISE EXCEPTION 'Transfer replay failed'; END IF;
 IF (public.mwd_contribute_demo(1000,c)->>'status') IS DISTINCT FROM 'already_processed' THEN RAISE EXCEPTION 'Contribution replay failed'; END IF;
 IF (public.mwd_pay_merchant_demo(p)->>'status') IS DISTINCT FROM 'already_processed' THEN RAISE EXCEPTION 'Merchant replay failed'; END IF;
 BEGIN
  PERFORM public.mwd_transfer_demo('TEST-2',1,gen_random_uuid());
  RAISE EXCEPTION 'Unexpected success';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Saldo ficticio disponible insuficiente' THEN RAISE; END IF; END;
END $$;
RESET ROLE;
DO $$
BEGIN
 IF (SELECT balance_cents FROM public.mwd_wallets WHERE account_code='TEST-1') IS DISTINCT FROM 6000::bigint
 OR (SELECT reserved_cents FROM public.mwd_wallets WHERE account_code='TEST-1') IS DISTINCT FROM 6000::bigint
 OR (SELECT balance_cents FROM public.mwd_wallets WHERE account_code='TEST-2') IS DISTINCT FROM 13000::bigint
 OR (SELECT count(*) FROM public.mwd_operations)<>3
 OR (SELECT sum(amount_cents) FROM public.mwd_operations)<>4000
 OR (SELECT status FROM public.mwd_payment_requests WHERE id='40000000-0000-4000-8000-000000000001') IS DISTINCT FROM 'pending'
 OR (SELECT status FROM public.mwd_payment_requests WHERE id='40000000-0000-4000-8000-000000000002') IS DISTINCT FROM 'paid'
 THEN RAISE EXCEPTION 'Incorrect final state'; END IF;
 IF has_function_privilege('anon','public.mwd_transfer_demo(text,bigint,uuid)','EXECUTE')
 OR has_function_privilege('anon','public.mwd_contribute_demo(bigint,uuid)','EXECUTE')
 OR has_function_privilege('anon','public.mwd_pay_merchant_demo(uuid)','EXECUTE') THEN RAISE EXCEPTION 'Anonymous debit permission'; END IF;
 RAISE NOTICE 'PASS: transfer, contribution and merchant available balance; replay; rollback; totals; anon restrictions';
END $$;
