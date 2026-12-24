'use strict';
// Draft, not executed. Synthetic audit only; no database, network or real transactions.
if(process.argv.length!==3||process.argv[2]!=='MWD_BATCH_INTEGRITY_12_AUTHORIZED')
  throw new Error('Explicit owner authorization required');
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {reviewBatchIntegrity}=require('./mwd-remittance-batch-integrity.manual.cjs');
const {createDemoFixture}=require('./mwd-offline-financial-fixture.manual.cjs');
const batch=()=>createDemoFixture().remittance;
function two(){
  const b=batch(), c=batch();
  const id='demo-zzzzzzzzzzzzzzzz', beneficiary='demo-yyyyyyyyyyyyyyyy';
  const order=c.orders[0];order.orderId=id;order.beneficiaryRef=beneficiary;
  for(let i=0;i<order.events.length;i++){
    order.events[i].orderId=id;
    order.events[i].eventId='demo-'+String(100+i).padStart(16,'0');
  }
  c.funding[0].orderId=id;c.funding[0].fundingRef='demo-gggggggggggggggg';
  c.payouts[0].orderId=id;c.payouts[0].beneficiaryRef=beneficiary;c.payouts[0].payoutRef='demo-hhhhhhhhhhhhhhhh';
  c.refunds[0].orderId=id;c.refunds[0].refundRef='demo-iiiiiiiiiiiiiiii';
  for(const key of ['orders','funding','payouts','refunds'])b[key].push(...c[key]);
  return b;
}
test('01 single valid order',()=>{
  const r=reviewBatchIntegrity(batch());assert.equal(r.orderCount,1);
  assert.equal(r.distinctEvents,3);assert.equal(r.batchAuditMatched,true);
});
test('02 independent orders',()=>{
  const r=reviewBatchIntegrity(two());assert.equal(r.orderCount,2);
  assert.equal(r.distinctEvents,6);assert.equal(r.batchAuditMatched,true);
});
test('03 cross-order event collision despite matched accounts',()=>{
  const b=two();b.orders[1].events[0].eventId=b.orders[0].events[0].eventId;
  const r=reviewBatchIntegrity(b);assert.equal(r.historicalRecordsMatched,true);
  assert.equal(r.crossOrderEventCollisionCount,1);assert.equal(r.eventIntegrityMatched,false);
  assert.equal(r.batchAuditMatched,false);assert.equal(r.distinctEvents,5);
});
test('04 two distinct cross-order collisions',()=>{
  const b=two();for(let i=0;i<2;i++)b.orders[1].events[i].eventId=b.orders[0].events[i].eventId;
  const r=reviewBatchIntegrity(b);assert.equal(r.crossOrderEventCollisionCount,2);
  assert.equal(r.perOrderDistinctEventCount,6);assert.equal(r.distinctEvents,4);
});
test('05 identical event retry within same order remains idempotent',()=>{
  const b=batch();b.orders[0].events.push({...b.orders[0].events[0]});
  const r=reviewBatchIntegrity(b);assert.equal(r.distinctEvents,3);assert.equal(r.batchAuditMatched,true);
});
test('06 conflicting replay rejected',()=>{
  const b=batch();b.orders[0].events.push({...b.orders[0].events[0],atMs:b.orders[0].events[0].atMs+1});
  assert.throws(()=>reviewBatchIntegrity(b),/conflicting event replay/);
});
test('07 wrong order binding rejected',()=>{
  const b=two();b.orders[1].events[0].orderId=b.orders[0].orderId;
  assert.throws(()=>reviewBatchIntegrity(b),/event binding mismatch/);
});
test('08 missing funding prevents positive audit',()=>{
  const b=two();b.funding.pop();const r=reviewBatchIntegrity(b);
  assert.equal(r.eventIntegrityMatched,true);assert.equal(r.historicalRecordsMatched,false);
  assert.equal(r.batchAuditMatched,false);
});
test('09 missing payout prevents positive audit',()=>{
  const b=two();b.payouts.pop();assert.equal(reviewBatchIntegrity(b).batchAuditMatched,false);
});
test('10 missing refund prevents positive audit',()=>{
  const b=two();b.refunds.pop();assert.equal(reviewBatchIntegrity(b).batchAuditMatched,false);
});
test('11 rejects live mode and preserves input',()=>{
  const b=two(),before=JSON.stringify(b);reviewBatchIntegrity(b);assert.equal(JSON.stringify(b),before);
  b.mode='LIVE';assert.throws(()=>reviewBatchIntegrity(b));
});
test('12 no reference exposure or real authority',()=>{
  const b=two(),r=reviewBatchIntegrity(b);assert.ok(Object.isFrozen(r));
  for(const k of ['settlementAuthorized','refundAuthorized','providerVerified','realMoneyEnabled'])
    assert.equal(r[k],false);
  for(const o of b.orders)assert.ok(!JSON.stringify(r).includes(o.orderId));
});
