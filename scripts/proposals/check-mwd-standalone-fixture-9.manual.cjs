'use strict';
// Manual synthetic regression suite; no network, persistence or real funds.
if(process.argv.length!==3||process.argv[2]!=='MWD_STANDALONE_FIXTURE_9_AUTHORIZED')process.exit(2);
const assert=require('node:assert/strict');
const {reviewSyntheticFunding}=require('./mwd-remittance-funding-reconciliation.manual.cjs');
const {reviewSyntheticPayoutBatch}=require('./mwd-remittance-payout-reconciliation.manual.cjs');
const {reviewSyntheticRefunds}=require('./mwd-remittance-refund-reconciliation.manual.cjs');
const suites=[
 ['funding',rows=>reviewSyntheticFunding({mode:'SYNTHETIC',orders:[],funding:rows})],
 ['payout',rows=>reviewSyntheticPayoutBatch({mode:'SYNTHETIC',orders:[],payouts:rows})],
 ['refund',rows=>reviewSyntheticRefunds({mode:'SYNTHETIC',policy:'FIXTURE_FULL_CHARGE',orders:[],refunds:rows})]
];
let count=0;
for(const [name,review] of suites){
  const r=review([]);assert.equal(r.mode,'SYNTHETIC');assert.equal(r.settlementAuthorized,false);count++;
  console.log('PASS '+name+' ordinary fixture');
  const custom=[];Object.setPrototypeOf(custom,Object.create(Array.prototype));
  assert.throws(()=>review(custom),/ordinary fixture array required/);count++;
  console.log('PASS '+name+' custom prototype rejected');
  let invoked=0;const rows=[];Object.defineProperty(rows,'0',{get(){invoked++;return {};}});
  assert.throws(()=>review(rows),/fixture data array required/);assert.equal(invoked,0);count++;
  console.log('PASS '+name+' getter not invoked');
}
assert.equal(count,9);
console.log('PASS 9 standalone synthetic boundary cases only.');
