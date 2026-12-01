'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {assemble}=require('../proposals/prepare-demo-composed-security.cjs');
const {names,sql}=assemble();
test('exact 22 distinct public functions and one final history definition',()=>{
 assert.equal(names.length,22);
 assert.equal(new Set(names).size,22);
 assert.equal((sql.match(/^create or replace function public\.mwd_history_demo\(/gim)||[]).length,1);
 assert.match(sql,/demo_merchant_legacy_unverified/);
 assert.match(sql,/mwd_history_receipts_v2_demo/);
 assert.equal((sql.match(/^CREATE POLICY /gm)||[]).length,6);
});
test('one disposable transaction, no commit or hosted deployment',()=>{
 assert.match(sql,/^BEGIN;/);
 assert.match(sql,/ROLLBACK;\s*$/);
 assert.equal((sql.match(/^BEGIN;/gm)||[]).length,1);
 assert.doesNotMatch(sql,/^COMMIT;/gm);
 assert.ok(sql.indexOf('DISPOSABLE_DATABASE_REQUIRED')<sql.indexOf('CREATE OR REPLACE FUNCTION'));
 assert.ok(sql.indexOf('BASELINE_DRIFT')<sql.indexOf('CREATE OR REPLACE FUNCTION'));
 assert.match(sql,/REAL_PAYMENTS_MUST_BE_DISABLED/);
});
test('25 function and six table baseline gates precede writes; permissions checked after',()=>{
 assert.match(sql,/count\(\*\) FROM composed_rpc_before\)<>25/);
 assert.match(sql,/count\(\*\) FROM composed_tables_before\)<>6/);
 assert.match(sql,/count\(\*\) FROM composed_acl_before\)<>22/);
 assert.ok(sql.indexOf('LOCK TABLE public.mwd_payment_requests')<sql.indexOf('INSERT INTO mwd_finance_private.demo_merchant_legacy_unverified'));
 assert.match(sql,/LEGACY_CLASSIFICATION_MISMATCH/);
 assert.match(sql,/HELPER_ACL_MISMATCH/);
 assert.match(sql,/RECEIPT_ACL_MISMATCH/);
});
test('deterministic assembly and no superseded history classifier',()=>{
 assert.deepEqual(assemble(),{names,sql});
 const history=sql.slice(sql.toLowerCase().indexOf('create or replace function public.mwd_history_demo('),sql.indexOf('CREATE FUNCTION public.mwd_history_receipts_v2_demo()'));
 assert.match(history,/has_live_reservation_session_v1/);
 assert.match(history,/demo_merchant_settlements/);
 assert.match(history,/null::boolean/);
});
