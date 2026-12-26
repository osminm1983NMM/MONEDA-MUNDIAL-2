-- Read-only catalog gate; not a migration. No rows from customer tables.
-- Expected fingerprints match the exact disposable candidate baseline.
-- A PASS is necessary but not sufficient for hosted installation.
BEGIN READ ONLY;
SET LOCAL statement_timeout='10s';
SET LOCAL lock_timeout='2s';
WITH expected(signature,fingerprint) AS (VALUES
 ('public.mwd_owner_cancel_pickup_code_demo(uuid)','a89aaa34a9a065916d832e65742b4e1e'),
 ('public.mwd_owner_issue_pickup_code_demo(uuid,uuid)','2eae584233bef0197ccf98d417c73407'),
 ('public.mwd_owner_mock_beneficiary_check_demo(uuid,uuid)','12b8cb28817e784408ecd4cc2f4d7d50'),
 ('public.mwd_owner_try_pickup_code_demo(uuid,text,uuid)','9c6b85f84dae7b7d9a8f5e507df1e7a2')
), inspected AS (
 SELECT e.signature, p.oid IS NOT NULL AS present,
 CASE WHEN p.oid IS NOT NULL THEN md5(pg_get_functiondef(p.oid))=e.fingerprint ELSE false END AS baseline_matches,
 coalesce(p.prosecdef AND p.provolatile='v'
   AND p.proconfig=ARRAY['search_path=""']::text[]
   AND pg_get_userbyid(p.proowner)='postgres',false) AS attributes_match,
 coalesce(NOT has_function_privilege('anon',p.oid,'EXECUTE')
   AND has_function_privilege('authenticated',p.oid,'EXECUTE'),false) AS grants_match
 FROM expected e LEFT JOIN pg_proc p ON p.oid=to_regprocedure(e.signature)
), dependencies(name) AS (VALUES
 ('orders'),('payout_assignments'),('pickup_code_samples'),('pickup_code_events'),('pickup_code_attempts')
), relation_checks AS (
 SELECT name,c.oid IS NOT NULL AND c.relkind IN ('r','p') AS present,
 coalesce(NOT has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
   AND NOT has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'),false) AS direct_access_denied
 FROM dependencies d LEFT JOIN pg_class c ON c.oid=to_regclass(format('mwd_remittance_demo_private.%I',d.name))
), helper_expected(signature,fingerprint,return_type,volatility) AS (VALUES
 ('mwd_remittance_demo_private.assert_owner()','424cb87d668a9c4f346b435997c92431','uuid','v'),
 ('mwd_pickup_private.has_live_reservation_session_v1()','444c0074c04712edb97ae03cefafeb02','boolean','s')
), helper_checks AS (
 SELECT e.signature,
 coalesce(md5(pg_get_functiondef(p.oid))=e.fingerprint,false) AS definition_matches,
 coalesce(p.prorettype=to_regtype(e.return_type)
   AND p.provolatile::text=e.volatility
   AND p.prosecdef AND p.proconfig=ARRAY['search_path=""']::text[]
   AND pg_get_userbyid(p.proowner)='postgres',false) AS attributes_match,
 coalesce(NOT has_function_privilege('anon',p.oid,'EXECUTE')
   AND NOT has_function_privilege('authenticated',p.oid,'EXECUTE'),false) AS restricted
 FROM helper_expected e LEFT JOIN pg_proc p ON p.oid=to_regprocedure(e.signature)
)
SELECT jsonb_build_object(
 'function_count', (SELECT count(*) FROM inspected WHERE present),
 'original_definitions_match', (SELECT bool_and(baseline_matches) FROM inspected),
 'function_attributes_match', (SELECT bool_and(attributes_match) FROM inspected),
 'function_grants_match', (SELECT bool_and(grants_match) FROM inspected),
 'required_tables_present', (SELECT bool_and(present) FROM relation_checks),
 'private_direct_access_denied', (SELECT bool_and(direct_access_denied) FROM relation_checks),
 'owner_helper_restricted', (SELECT restricted FROM helper_checks WHERE signature='mwd_remittance_demo_private.assert_owner()'),
 'session_helper_restricted', (SELECT restricted FROM helper_checks WHERE signature='mwd_pickup_private.has_live_reservation_session_v1()'),
 'authorization_definitions_match', (SELECT bool_and(definition_matches) FROM helper_checks),
 'authorization_attributes_match', (SELECT bool_and(attributes_match) FROM helper_checks),
 'catalog_gate_pass', (SELECT bool_and(present AND baseline_matches AND attributes_match AND grants_match) FROM inspected)
    AND (SELECT bool_and(present AND direct_access_denied) FROM relation_checks)
    AND (SELECT bool_and(definition_matches AND attributes_match AND restricted) FROM helper_checks)
);
COMMIT;
