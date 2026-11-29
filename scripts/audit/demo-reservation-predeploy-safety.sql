-- Read-only predeployment check. Static mutation scan is a heuristic, not a complete call graph.
WITH mutators AS (
 SELECT p.oid,n.nspname,p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE p.prokind='f' AND n.nspname NOT IN ('pg_catalog','information_schema','extensions')
 AND p.prosrc ~* '(update|insert[[:space:]]+into|delete[[:space:]]+from)[[:space:]]+(public[.])?mwd_wallets'
), checks AS (
 SELECT 'no_unreviewed_literal_wallet_mutators' control, count(*) FILTER (WHERE nspname<>'public' OR proname NOT IN ('mwd_contribute_demo','mwd_transfer_demo','mwd_handle_new_user'))=0 AND count(*)=3 pass FROM mutators
 UNION ALL SELECT 'no_anon_execute_on_literal_wallet_mutators',NOT EXISTS(SELECT 1 FROM mutators WHERE has_function_privilege('anon',oid,'EXECUTE'))
 UNION ALL SELECT 'no_client_wallet_insert_update_delete',NOT EXISTS(
 SELECT 1 FROM (VALUES ('anon'),('authenticated')) r(role_name)
 WHERE has_table_privilege(role_name,'public.mwd_wallets','INSERT,UPDATE,DELETE,TRUNCATE')
 OR has_any_column_privilege(role_name,'public.mwd_wallets','INSERT,UPDATE'))
 UNION ALL SELECT 'wallet_rls_enabled',coalesce((SELECT relrowsecurity FROM pg_class WHERE oid='public.mwd_wallets'::regclass),false)
 UNION ALL SELECT 'wallet_balance_nonnull',EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='mwd_wallets' AND column_name='balance_cents' AND is_nullable='NO')
 UNION ALL SELECT 'existing_balances_within_demo_range',NOT EXISTS(SELECT 1 FROM public.mwd_wallets WHERE balance_cents IS NULL OR balance_cents NOT BETWEEN 0 AND 100000000000)
)
SELECT control,CASE WHEN pass THEN 'PASS' ELSE 'REVIEW_REQUIRED' END status FROM checks ORDER BY control;
