-- Read-only compatibility fence for the hosted DEMO before a future migration.
-- Digests capture the exact two reviewed PostgreSQL function definitions.
-- Any drift requires a new review; do not overwrite newer live definitions.
WITH expected(signature,definition_digest) AS (VALUES
 ('public.mwd_contribute_demo(bigint,uuid)','62c8cc6b7a453e2c069d875eb6b85df9'),
 ('public.mwd_transfer_demo(text,bigint,uuid)','9ac30dd2f5613029061e29a3294bd985')
), checks AS (
 SELECT signature AS control,coalesce(md5(pg_get_functiondef(to_regprocedure(signature)))=definition_digest,false) AS pass FROM expected
 UNION ALL SELECT 'postgres_major_17',current_setting('server_version_num')::int BETWEEN 170000 AND 179999
 UNION ALL SELECT 'private_schema_present',to_regnamespace('mwd_pickup_private') IS NOT NULL
 UNION ALL SELECT 'auth_helpers_present',to_regprocedure('auth.uid()') IS NOT NULL AND to_regprocedure('auth.jwt()') IS NOT NULL
 UNION ALL SELECT 'reservation_table_absent',to_regclass('mwd_pickup_private.demo_mwd_reservations') IS NULL
 UNION ALL SELECT 'reserved_column_absent',NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='mwd_wallets' AND column_name='reserved_cents')
)
SELECT control,CASE WHEN pass THEN 'PASS' ELSE 'REVIEW_REQUIRED' END AS status FROM checks ORDER BY control;
