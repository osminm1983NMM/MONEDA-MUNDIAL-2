-- PROPOSAL ONLY: disposable fixture, never shared DEMO or production.
-- psql -X -v ON_ERROR_STOP=1 -f this_file.sql
-- Fixture database must be independently provisioned and explicitly marked.
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '15s';
DO $guard$
BEGIN
 IF current_database() <> 'mwd_rls_fixture'
 OR shobj_description((SELECT oid FROM pg_database WHERE datname=current_database()),'pg_database')
 IS DISTINCT FROM 'MWD_DISPOSABLE_RLS_FIXTURE_ONLY'
 THEN RAISE EXCEPTION 'Disposable fixture required'; END IF;
END
$guard$;
DO $review$
DECLARE target record; relation_oid oid; found_count integer:=0;
BEGIN
 FOR target IN SELECT * FROM (VALUES
 ('mwd_core','countries'),('mwd_core','country_currencies'),
 ('mwd_core','currencies'),('mwd_core','payment_corridors'),
 ('mwd_planning','requirements')) AS t(schema_name,table_name)
 LOOP
  SELECT c.oid INTO STRICT relation_oid FROM pg_class c
  JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname=target.schema_name AND c.relname=target.table_name
    AND c.relkind='r' AND NOT c.relrowsecurity
    AND NOT c.relforcerowsecurity AND pg_get_userbyid(c.relowner)='postgres';
  IF EXISTS (SELECT 1 FROM pg_policy WHERE polrelid=relation_oid)
     OR has_schema_privilege('anon',target.schema_name,'USAGE')
     OR has_schema_privilege('authenticated',target.schema_name,'USAGE')
     OR has_any_column_privilege('anon',relation_oid,'SELECT,INSERT,UPDATE,REFERENCES')
     OR has_any_column_privilege('authenticated',relation_oid,'SELECT,INSERT,UPDATE,REFERENCES')
     OR has_table_privilege('anon',relation_oid,'DELETE,TRUNCATE,TRIGGER')
     OR has_table_privilege('authenticated',relation_oid,'DELETE,TRUNCATE,TRIGGER')
  THEN RAISE EXCEPTION 'Baseline access changed; review required'; END IF;
  EXECUTE format('ALTER TABLE %I.%I ENABLE ROW LEVEL SECURITY',target.schema_name,target.table_name);
  IF NOT EXISTS(SELECT 1 FROM pg_class WHERE oid=relation_oid AND relrowsecurity AND NOT relforcerowsecurity)
  THEN RAISE EXCEPTION 'Expected RLS state not reached'; END IF;
  found_count:=found_count+1;
 END LOOP;
 IF found_count<>5 THEN RAISE EXCEPTION 'Unexpected target count'; END IF;
END
$review$;
-- No policies or grants added, no FORCE RLS: owner behavior remains unchanged.
-- Before deployment independently review external jobs, role inheritance,
-- service integrations, and access under application identities.
ROLLBACK;
