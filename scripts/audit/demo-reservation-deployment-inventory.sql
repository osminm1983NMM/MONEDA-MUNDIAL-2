-- Read-only DEMO reservation deployment inventory. No DDL or data changes.
WITH checks AS (
 SELECT 'reservation_column' AS control, EXISTS (
 SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='mwd_wallets' AND column_name='reserved_cents' AND data_type='bigint' AND is_nullable='NO') AS present
 UNION ALL SELECT 'reservation_table',to_regclass('mwd_pickup_private.demo_mwd_reservations') IS NOT NULL
 UNION ALL SELECT 'reservation_constraint',EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid=to_regclass('public.mwd_wallets') AND conname='mwd_wallet_reserved_within_total' AND convalidated)
 UNION ALL SELECT 'reserve_helper',to_regprocedure('mwd_pickup_private.reserve_mwd_demo_v1(uuid,uuid,bigint)') IS NOT NULL
 UNION ALL SELECT 'release_helper',to_regprocedure('mwd_pickup_private.release_mwd_demo_v1(uuid,uuid,text)') IS NOT NULL
 UNION ALL SELECT 'expiry_helper',to_regprocedure('mwd_pickup_private.expire_mwd_wallet_holds_v1(uuid,integer)') IS NOT NULL
 UNION ALL SELECT 'reconciliation_view',to_regclass('mwd_pickup_private.demo_mwd_reservation_reconciliation_v1') IS NOT NULL
 UNION ALL SELECT 'wallet_rpc',to_regprocedure('public.mwd_demo_reservation_wallet_v1()') IS NOT NULL
 UNION ALL SELECT 'list_rpc',to_regprocedure('public.mwd_demo_reservation_list_v1(integer,timestamptz,uuid)') IS NOT NULL
 UNION ALL SELECT 'cancel_rpc',to_regprocedure('public.mwd_demo_reservation_cancel_v1(uuid)') IS NOT NULL
 UNION ALL SELECT 'create_rpc',to_regprocedure('public.mwd_demo_reservation_create_v1(uuid,bigint)') IS NOT NULL
 UNION ALL SELECT 'transfer_reserved_guard',EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.mwd_transfer_demo(text,bigint,uuid)') AND prosrc LIKE '%v_balance - v_reserved < p_amount_cents%')
 UNION ALL SELECT 'contribution_reserved_guard',EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.mwd_contribute_demo(bigint,uuid)') AND prosrc LIKE '%v_balance - v_reserved < p_amount_cents%')
)
SELECT control,CASE WHEN present THEN 'PRESENT_REQUIRES_VERIFICATION' ELSE 'NOT_INSTALLED' END AS status FROM checks ORDER BY control;
