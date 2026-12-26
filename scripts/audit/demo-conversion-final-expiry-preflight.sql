-- DEMO catalog-only gate for final conversion expiry proposal.
-- No customer rows, RPC calls, writes or authorization to deploy.
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout='10s';
SET LOCAL lock_timeout='2s';
WITH expected(signature,fingerprint,volatility,definer,auth_exec) AS (VALUES
 ('public.mwd_conversion_confirm_demo(uuid)','e366f92dbf9487037fb40dba122f44ec','v',true,true),
 ('mwd_pickup_private.has_live_reservation_session_v1()','444c0074c04712edb97ae03cefafeb02','s',true,false),
 ('mwd_swap_private.ensure_demo_balances(uuid)','3ffe36ccebb68e4bd87cbe4eb5d17366','v',false,false)
), functions AS (
 SELECT e.signature,coalesce(md5(pg_get_functiondef(p.oid))=e.fingerprint
 AND p.provolatile::text=e.volatility AND p.prosecdef=e.definer
 AND p.proconfig=ARRAY['search_path=""']::text[]
 AND pg_get_userbyid(p.proowner)='postgres'
 AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
 AND has_function_privilege('authenticated',p.oid,'EXECUTE')=e.auth_exec,false) AS matches
 FROM expected e LEFT JOIN pg_proc p ON p.oid=to_regprocedure(e.signature)
), names(name) AS (VALUES ('demo_quotes'),('demo_conversions'),('demo_pool'),('demo_balances'),('demo_journal')),
 relations AS (
 SELECT n.name,coalesce(c.relkind IN ('r','p')
 AND NOT has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
 AND NOT has_any_column_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,REFERENCES')
 AND NOT has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
 AND NOT has_any_column_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,REFERENCES'),false) AS matches
 FROM names n LEFT JOIN pg_class c ON c.oid=to_regclass(format('mwd_swap_private.%I',n.name))
)
SELECT jsonb_build_object('functions_expected',3,'functions_matched',(SELECT count(*) FROM functions WHERE matches),
 'tables_expected',5,'tables_matched',(SELECT count(*) FROM relations WHERE matches),
 'catalog_gate_pass',(SELECT count(*)=3 AND bool_and(matches) FROM functions)
 AND (SELECT count(*)=5 AND bool_and(matches) FROM relations));
COMMIT;
