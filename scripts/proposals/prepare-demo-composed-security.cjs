'use strict';
// Assemble a disposable rehearsal only. No database connection or file mutation.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=__dirname;
const pins={
 'demo-joint-session-ddl.sql':'2496305a2b1ac6d66c214b586da9d43e446d0f58',
 'demo-combined-table-guard.sql':'61ca74d82e7591d6f58f1d0fa44df0888553c112',
 'demo-pickup-expiry-clock-rehearsal.sql':'302ba7005a7e8a63f6b3f42718886c3969e6494f',
 'demo-partner-concurrency-rehearsal.sql':'c941a07242a1654439872fdef9ce72956a31d015',
 'demo-merchant-session-legacy-rehearsal.sql':'bd3d528bf496fa7f894238e2ec9d22a8c53273d7',
 'demo-composed-security-preflight.sql':'addad2eb54457583b15f1472c56404d30b1bd46f',
 'demo-session-install-table-preflight.sql':'56385355031a4e56871d0234f1080312a9a90c3e'
};
function read(name){
 const b=fs.readFileSync(path.join(root,name));
 assert.equal(crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),pins[name],'source drift '+name);
 return b.toString('utf8');
}
function defs(s){return [...s.matchAll(/^CREATE OR REPLACE FUNCTION public\.([a-z0-9_]+)\([\s\S]*?\$function\$;/gm)].map(m=>({name:m[1],sql:m[0]}));}
function assemble(){
 const session=defs(read('demo-joint-session-ddl.sql'));
 const pickup=defs(read('demo-pickup-expiry-clock-rehearsal.sql'));
 const partner=defs(read('demo-partner-concurrency-rehearsal.sql'));
 assert.deepEqual([session.length,pickup.length,partner.length],[13,4,3]);
 const merchant=read('demo-merchant-session-legacy-rehearsal.sql');
 const merchantBody=merchant.slice(merchant.indexOf('CREATE TABLE mwd_finance_private.demo_merchant_legacy_unverified'));
 assert.ok(merchantBody.startsWith('CREATE TABLE'));
 const merchantNames=[...merchantBody.matchAll(/^create (?:or replace )?function public\.([a-z0-9_]+)\(/gim)].map(m=>m[1]);
 assert.deepEqual(merchantNames,['mwd_pay_merchant_demo','mwd_history_demo','mwd_history_receipts_v2_demo']);
 const remaining=session.filter(x=>x.name!=='mwd_history_demo').concat(pickup,partner);
 const names=remaining.map(x=>x.name).concat(merchantNames);
 assert.equal(names.length,22);assert.equal(new Set(names).size,22);
 const policy=read('demo-combined-table-guard.sql');
 const policies=policy.slice(policy.indexOf('GRANT EXECUTE'));
 assert.equal((policies.match(/^CREATE POLICY /gm)||[]).length,6);
 const pre=read('demo-composed-security-preflight.sql').trim().replace(/;$/,'');
 const tables=read('demo-session-install-table-preflight.sql').trim().replace(/;$/,'');
 assert.equal((pre.match(/\('[^']+','[0-9a-f]{32}','[sv]'\)/g)||[]).length,25);
 // Both preflights compare against hosted baseline metadata. This rehearsal
 // intentionally refuses an approximate fixture rather than relaxing checks.
 const header=[
 'BEGIN;',
 "SET LOCAL lock_timeout='2s';",
 "SET LOCAL statement_timeout='30s';",
 "DO $isolation$ BEGIN IF current_database()<>'mwd_composed_release_fixture' OR (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database()) IS DISTINCT FROM 'MWD_DISPOSABLE_COMPOSED_RELEASE_20261130' THEN RAISE EXCEPTION 'DISPOSABLE_DATABASE_REQUIRED'; END IF; END $isolation$;",
 "CREATE TEMP TABLE composed_rpc_before ON COMMIT DROP AS "+pre+";",
 "CREATE TEMP TABLE composed_tables_before ON COMMIT DROP AS "+tables+";",
 "DO $baseline$ BEGIN IF (SELECT count(*) FROM composed_rpc_before)<>25 OR EXISTS(SELECT 1 FROM composed_rpc_before WHERE matches IS DISTINCT FROM true) OR (SELECT count(*) FROM composed_tables_before)<>6 OR EXISTS(SELECT 1 FROM composed_tables_before WHERE matches IS DISTINCT FROM true) THEN RAISE EXCEPTION 'BASELINE_DRIFT'; END IF; IF EXISTS(SELECT 1 FROM mwd_finance_private.demo_fee_routes WHERE real_payments_enabled IS DISTINCT FROM false) THEN RAISE EXCEPTION 'REAL_PAYMENTS_MUST_BE_DISABLED'; END IF; IF to_regprocedure('public.mwd_history_receipts_v2_demo()') IS NOT NULL OR to_regclass('mwd_finance_private.demo_merchant_legacy_unverified') IS NOT NULL OR to_regclass('mwd_finance_private.demo_merchant_settlements') IS NOT NULL THEN RAISE EXCEPTION 'EXISTING_RECEIPT_OBJECTS'; END IF; END $baseline$;",
 "LOCK TABLE public.mwd_payment_requests IN SHARE ROW EXCLUSIVE MODE;",
 "CREATE TEMP TABLE composed_acl_before ON COMMIT DROP AS SELECT p.oid,p.proacl,p.proowner,p.proconfig,p.provolatile,p.prosecdef,p.prolang,p.prorettype,p.proargtypes FROM composed_rpc_before b JOIN pg_proc p ON p.oid=to_regprocedure(b.signature) WHERE b.signature LIKE 'public.%';"
 ].join('\n');
 const tail=[
 "DO $post$ BEGIN IF (SELECT count(*) FROM composed_acl_before)<>22 OR (SELECT count(*) FROM composed_acl_before b JOIN pg_proc p USING(oid) WHERE b.proacl IS NOT DISTINCT FROM p.proacl AND b.proowner=p.proowner AND b.proconfig IS NOT DISTINCT FROM p.proconfig AND b.provolatile=p.provolatile AND b.prosecdef=p.prosecdef AND (b.prolang=p.prolang OR (p.oid=to_regprocedure('public.mwd_history_demo()') AND b.prolang=(SELECT oid FROM pg_language WHERE lanname='sql') AND p.prolang=(SELECT oid FROM pg_language WHERE lanname='plpgsql'))) AND b.prorettype=p.prorettype AND b.proargtypes=p.proargtypes AND NOT has_function_privilege('anon',p.oid,'EXECUTE') AND has_function_privilege('authenticated',p.oid,'EXECUTE'))<>22 THEN RAISE EXCEPTION 'RPC_METADATA_CHANGED'; END IF; IF (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND policyname='mwd_require_live_session' AND permissive='RESTRICTIVE')<>6 THEN RAISE EXCEPTION 'POLICY_MISMATCH'; END IF; IF NOT has_function_privilege('authenticated','public.mwd_history_receipts_v2_demo()','EXECUTE') OR has_function_privilege('anon','public.mwd_history_receipts_v2_demo()','EXECUTE') OR has_function_privilege('service_role','public.mwd_history_receipts_v2_demo()','EXECUTE') THEN RAISE EXCEPTION 'RECEIPT_ACL_MISMATCH'; END IF; IF NOT has_function_privilege('authenticated','mwd_pickup_private.has_live_reservation_session_v1()','EXECUTE') OR has_schema_privilege('authenticated','mwd_pickup_private','USAGE') OR has_function_privilege('anon','mwd_pickup_private.has_live_reservation_session_v1()','EXECUTE') THEN RAISE EXCEPTION 'HELPER_ACL_MISMATCH'; END IF; IF (SELECT count(*) FROM mwd_finance_private.demo_merchant_legacy_unverified)<>(SELECT count(*) FROM public.mwd_payment_requests WHERE status='paid') OR EXISTS(SELECT 1 FROM mwd_finance_private.demo_merchant_settlements) THEN RAISE EXCEPTION 'LEGACY_CLASSIFICATION_MISMATCH'; END IF; END $post$;",
 "-- Deliberately roll back. This output is not an installer.",
 "ROLLBACK;"
 ].join('\n');
 return {names,sql:[header,...remaining.map(x=>x.sql),merchantBody,policies,tail].join('\n\n')+'\n'};
}
if(require.main===module)process.stdout.write(assemble().sql);
module.exports={assemble};
