'use strict';
// Manual synthetic regression suite. No network, database, APK or live money.
if(process.argv.length!==3||process.argv[2]!=='MWD_RECONCILIATION_BOUNDARY_6_AUTHORIZED')process.exit(2);
const assert=require('node:assert/strict');
const {reviewDualReconciliation:dual}=require('./mwd-remittance-dual-reconciliation.manual.cjs');
const {reviewCompleteReconciliation:complete}=require('./mwd-remittance-complete-reconciliation.manual.cjs');
const base={mode:'SYNTHETIC',orders:[],funding:[],payouts:[]};
const reviewers=[orders=>dual({...base,orders}),orders=>complete({...base,orders,policy:'FIXTURE_FULL_CHARGE',refunds:[]})];
const cases=[
 ['ordinary empty fixture remains valid',()=>{for(const review of reviewers){const r=review([]);assert.equal(r.mode,'SYNTHETIC');assert.equal(r.settlementAuthorized,false);}}],
 ['custom prototype rejected before normalization',()=>{for(const review of reviewers){const a=[];Object.setPrototypeOf(a,Object.create(Array.prototype));assert.throws(()=>review(a),/ordinary fixture array required/);}}],
 ['sparse arrays rejected',()=>{for(const review of reviewers)assert.throws(()=>review(Array(1)),TypeError);}],
 ['getter rejected without invocation',()=>{for(const review of reviewers){let calls=0;const a=[];Object.defineProperty(a,'0',{get(){calls++;return {};}});assert.throws(()=>review(a),TypeError);assert.equal(calls,0);}}],
 ['oversized string rejected during snapshot',()=>{for(const review of reviewers)assert.throws(()=>review(['x'.repeat(1025)]),/invalid fixture value|fixture data required/);}],
 ['aggregate node budget enforced',()=>{for(const review of reviewers){const row=Array(201).fill(null);const a=Array(500).fill(row);assert.throws(()=>review(a),/fixture limit/);}}]
];
for(const [label,check] of cases){check();console.log('PASS '+label);}
console.log('PASS 6 synthetic reconciliation boundary cases; no settlement or deployment authorized.');
