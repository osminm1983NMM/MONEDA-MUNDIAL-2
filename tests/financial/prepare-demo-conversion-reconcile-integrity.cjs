'use strict';
// Generator only: no database connections, no subprocesses.
// Authorized synthetic CI only; do not pipe into a hosted database.
const fs=require('node:fs');
const path=require('node:path');
if(process.env.GITHUB_ACTIONS!=='true'||process.env.MWD_RECONCILE_TEST_AUTHORIZATION!=='RECONCILE_SYNTHETIC_ONLY')throw Error('EXPLICIT_SYNTHETIC_AUTHORIZATION_REQUIRED');
const root=path.resolve(__dirname,'../..');
const fixture=fs.readFileSync(path.join(__dirname,'fixtures/demo-conversion-reconcile-integrity.sql'),'utf8');
const review=fs.readFileSync(path.join(root,'scripts/proposals/demo-conversion-reconcile-integrity-review.sql'),'utf8');
if(!review.trimEnd().endsWith('ROLLBACK;')||!review.includes('RECONCILE_BASELINE_MISMATCH')||!fixture.includes('EMPTY_DISPOSABLE_FIXTURE_REQUIRED'))throw Error('UNREVIEWED_INPUT');
const inner=review.replace(/^([\s\S]*?)\nBEGIN;\n/,'').replace(/\nROLLBACK;\s*$/,'');
if(/^\s*(BEGIN|COMMIT|ROLLBACK)\s*;/im.test(inner))throw Error('UNEXPECTED_TRANSACTION_BOUNDARY');
process.stdout.write(fixture+'\n'+inner+'\n'+String.raw`
INSERT INTO auth.users(id) VALUES ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
INSERT INTO auth.sessions VALUES ('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001',NULL),('10000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002',NULL);
INSERT INTO mwd_swap_private.demo_quotes VALUES
 ('20000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','executed','COIN','STABLE',1000000,1900000,100000,2,clock_timestamp()-interval '1 hour'),
 ('20000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001','executed','STABLE','COIN',2000000,950000,50000,2,clock_timestamp()-interval '1 hour'),
 ('20000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000001','quoted','COIN','STABLE',1000000,1900000,100000,2,clock_timestamp()+interval '1 hour'),
 ('20000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000001','quoted','COIN','STABLE',1000000,1900000,100000,2,clock_timestamp()-interval '1 hour');
INSERT INTO mwd_swap_private.demo_conversions SELECT id,id,user_id,from_asset,to_asset,amount_in_micro,amount_out_micro,fee_out_micro,stable_per_coin FROM mwd_swap_private.demo_quotes WHERE status='executed';
INSERT INTO mwd_swap_private.demo_balances VALUES ('COIN',10000000),('STABLE',10000000);
INSERT INTO mwd_swap_private.demo_journal VALUES (1,-1000000),(2,1000000);
CREATE TEMP TABLE reconcile_snapshot AS
 SELECT 'quotes' AS relation, jsonb_agg(to_jsonb(t) ORDER BY id) AS rows FROM mwd_swap_private.demo_quotes t
 UNION ALL SELECT 'conversions',jsonb_agg(to_jsonb(t) ORDER BY id) FROM mwd_swap_private.demo_conversions t
 UNION ALL SELECT 'balances',jsonb_agg(to_jsonb(t) ORDER BY asset_code) FROM mwd_swap_private.demo_balances t
 UNION ALL SELECT 'journal',jsonb_agg(to_jsonb(t) ORDER BY id) FROM mwd_swap_private.demo_journal t;
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000001',true);
SELECT set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000001"}',true);
SET LOCAL ROLE authenticated;
DO $valid$
DECLARE i integer; expected text; q uuid; result jsonb;
BEGIN
 FOR i IN 1..4 LOOP
 q:=('20000000-0000-4000-8000-00000000000'||i)::uuid;
 expected:=CASE WHEN i<=2 THEN 'executed' WHEN i=3 THEN 'quoted' ELSE 'expired' END;
 result:=public.mwd_conversion_reconcile_demo(q);
 IF result->>'status' IS DISTINCT FROM expected OR result->>'quoteId' IS DISTINCT FROM q::text OR result->'realPaymentsEnabled' IS DISTINCT FROM 'false'::jsonb OR (i<=2 AND result->>'conversionId' IS DISTINCT FROM q::text) OR (i>2 AND result->'conversionId' IS DISTINCT FROM 'null'::jsonb)
 THEN RAISE EXCEPTION 'UNEXPECTED_VALID_RESPONSE'; END IF;
 END LOOP;
END $valid$;
RESET ROLE;
-- Each corruption is introduced and undone in a nested subtransaction.
DO $corruption$
DECLARE col text; val text; q uuid; changed integer;
BEGIN
 FOR q IN SELECT id FROM mwd_swap_private.demo_quotes WHERE status='executed' LOOP
 FOR col,val IN SELECT * FROM (VALUES ('from_asset','INVALID'),('to_asset','INVALID'),('amount_in_micro','10000001'),('amount_out_micro','10000002'),('fee_out_micro','12345'),('stable_per_coin','99')) t(c,v) LOOP
 BEGIN
 EXECUTE format('UPDATE mwd_swap_private.demo_conversions SET %I=%L WHERE quote_id=$1',col,val) USING q;
 GET DIAGNOSTICS changed=ROW_COUNT;
 IF changed<>1 THEN RAISE EXCEPTION 'BAD_FIXTURE'; END IF;
 SET LOCAL ROLE authenticated;
 PERFORM public.mwd_conversion_reconcile_demo(q);
 RAISE EXCEPTION 'MISMATCH_ACCEPTED';
 EXCEPTION WHEN SQLSTATE '55000' THEN
 IF SQLERRM<>'Conciliación pendiente de revisión' THEN RAISE; END IF;
 END;
 RESET ROLE;
 END LOOP;
 END LOOP;
END $corruption$;
-- Missing settlement and wrong settlement owner must also fail closed.
DO $missing$
DECLARE q uuid:='20000000-0000-4000-8000-000000000001';
BEGIN
 BEGIN
 DELETE FROM mwd_swap_private.demo_conversions WHERE quote_id=q;
 SET LOCAL ROLE authenticated;
 PERFORM public.mwd_conversion_reconcile_demo(q);
 RAISE EXCEPTION 'MISSING_SETTLEMENT_ACCEPTED';
 EXCEPTION WHEN SQLSTATE '55000' THEN
 IF SQLERRM<>'Conciliación pendiente de revisión' THEN RAISE; END IF;
 END;
 RESET ROLE;
 BEGIN
 UPDATE mwd_swap_private.demo_conversions SET user_id='00000000-0000-4000-8000-000000000002' WHERE quote_id=q;
 SET LOCAL ROLE authenticated;
 PERFORM public.mwd_conversion_reconcile_demo(q);
 RAISE EXCEPTION 'FOREIGN_SETTLEMENT_ACCEPTED';
 EXCEPTION WHEN SQLSTATE '55000' THEN
 IF SQLERRM<>'Conciliación pendiente de revisión' THEN RAISE; END IF;
 END;
 RESET ROLE;
END $missing$;
-- Foreign account and revoked session.
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000002',true);
SELECT set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000002"}',true);
SET LOCAL ROLE authenticated;
DO $foreign$
BEGIN
 BEGIN
 PERFORM public.mwd_conversion_reconcile_demo('20000000-0000-4000-8000-000000000001');
 RAISE EXCEPTION 'FOREIGN_ACCEPTED';
 EXCEPTION WHEN SQLSTATE '22023' THEN IF SQLERRM<>'Referencia no disponible' THEN RAISE; END IF; END;
END $foreign$;
RESET ROLE;
DELETE FROM auth.sessions WHERE id='10000000-0000-4000-8000-000000000001';
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000001',true);
SELECT set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000001"}',true);
SET LOCAL ROLE authenticated;
DO $revoked$
BEGIN
 BEGIN
 PERFORM public.mwd_conversion_reconcile_demo('20000000-0000-4000-8000-000000000001');
 RAISE EXCEPTION 'REVOKED_ACCEPTED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $revoked$;
RESET ROLE;
DO $preserved$
BEGIN
 IF EXISTS (
 WITH actual AS (
 SELECT 'quotes' AS relation, jsonb_agg(to_jsonb(t) ORDER BY id) AS rows FROM mwd_swap_private.demo_quotes t
 UNION ALL SELECT 'conversions',jsonb_agg(to_jsonb(t) ORDER BY id) FROM mwd_swap_private.demo_conversions t
 UNION ALL SELECT 'balances',jsonb_agg(to_jsonb(t) ORDER BY asset_code) FROM mwd_swap_private.demo_balances t
 UNION ALL SELECT 'journal',jsonb_agg(to_jsonb(t) ORDER BY id) FROM mwd_swap_private.demo_journal t
 )
 SELECT 1 FROM actual a FULL JOIN reconcile_snapshot b USING(relation)
 WHERE a.relation IS NULL OR b.relation IS NULL OR a.rows IS DISTINCT FROM b.rows
 )
 OR (SELECT count(*) FROM mwd_swap_private.demo_conversions)<>2
 OR (SELECT count(*) FROM mwd_swap_private.demo_quotes)<>4
 OR EXISTS(SELECT 1 FROM mwd_swap_private.demo_conversions c JOIN mwd_swap_private.demo_quotes q ON q.id=c.quote_id WHERE (c.from_asset,c.to_asset,c.amount_in_micro,c.amount_out_micro,c.fee_out_micro,c.stable_per_coin) IS DISTINCT FROM (q.from_asset,q.to_asset,q.amount_in_micro,q.amount_out_micro,q.fee_out_micro,q.stable_per_coin))
 OR (SELECT count(*) FROM mwd_swap_private.demo_balances WHERE balance_micro=10000000)<>2
 OR (SELECT count(*) FROM mwd_swap_private.demo_journal)<>2
 OR (SELECT sum(delta_micro) FROM mwd_swap_private.demo_journal)<>0
 THEN RAISE EXCEPTION 'UNEXPECTED_MUTATION'; END IF;
END $preserved$;
ROLLBACK;
`);
