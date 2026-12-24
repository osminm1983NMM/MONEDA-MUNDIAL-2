'use strict';
// Draft tests only. Do not execute without explicit owner authorization.
if(process.argv.length!==3||process.argv[2]!=='MWD_REFUND_DISCLOSURE_12_AUTHORIZED')
  throw new Error('Explicit owner authorization required');
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {createDemoFixture}=require('./mwd-offline-financial-fixture.manual.cjs');
const {buildRefundDisclosure}=require('./mwd-refund-disclosure.manual.cjs');
function flags(r){
  assert.equal(r.mode,'SYNTHETIC');
  for(const key of ['realMoneyEnabled','settlementAuthorized','refundAuthorized','hnlRecoveryVerified','receiptIssued'])
    assert.equal(r[key],false);
}
function blocked(f){
  const r=buildRefundDisclosure(f);
  assert.equal(r.status,'REVIEW_REQUIRED');assert.equal(r.amounts,null);flags(r);
}
function noSettlement(f){
  for(const k of ['funding','payouts','refunds'])f.remittance[k]=[];
}
test('01 full refund does not erase historical HNL payout',()=>{
  const r=buildRefundDisclosure(createDemoFixture());
  assert.equal(r.status,'FIXTURE_MATCH');assert.equal(r.amounts.usdNet,'USD 0.00');
  assert.equal(r.amounts.hnlPayout,'HNL 2500.00');
  assert.match(r.recoveryNotice,/no está verificada/);flags(r);
});
test('02 paid order retains gross USD charge and HNL payout',()=>{
  const f=createDemoFixture();f.remittance.orders[0].events.pop();f.remittance.refunds=[];
  const r=buildRefundDisclosure(f);assert.equal(r.status,'FIXTURE_MATCH');
  assert.equal(r.amounts.usdNet,'USD 102.00');assert.equal(r.amounts.hnlPayout,'HNL 2500.00');flags(r);
});
test('03 quoted order has no historical settlement',()=>{
  const f=createDemoFixture();f.remittance.orders[0].events=[];noSettlement(f);
  const r=buildRefundDisclosure(f);assert.equal(r.status,'FIXTURE_MATCH');
  assert.equal(r.amounts.usdNet,'USD 0.00');assert.equal(r.amounts.hnlPayout,'HNL 0.00');flags(r);
});
test('04 missing USD funding blocks amounts',()=>{const f=createDemoFixture();f.remittance.funding=[];blocked(f);});
test('05 missing HNL payout blocks amounts',()=>{const f=createDemoFixture();f.remittance.payouts=[];blocked(f);});
test('06 missing USD refund blocks amounts',()=>{const f=createDemoFixture();f.remittance.refunds=[];blocked(f);});
test('07 one cent USD refund mismatch blocks amounts',()=>{const f=createDemoFixture();f.remittance.refunds[0].amountMinor='10199';blocked(f);});
test('08 one cent HNL payout mismatch blocks amounts',()=>{const f=createDemoFixture();f.remittance.payouts[0].amountMinor='250001';blocked(f);});
test('09 conflicting event replay rejected',()=>{
  const f=createDemoFixture(),e=f.remittance.orders[0].events;
  e.push({...e[0],atMs:e[0].atMs+1});assert.throws(()=>buildRefundDisclosure(f));
});
test('10 live input rejected',()=>{const f=createDemoFixture();f.mode='LIVE';assert.throws(()=>buildRefundDisclosure(f));});
test('11 exact decimal presentation without floating point',()=>{
  const f=createDemoFixture();f.remittance.orders[0].quote.destinationMinor='250001';
  f.remittance.payouts[0].amountMinor='250001';
  const r=buildRefundDisclosure(f);assert.equal(r.amounts.hnlPayout,'HNL 2500.01');flags(r);
});
test('12 immutable disclosure without identifiers or input mutation',()=>{
  const f=createDemoFixture(),before=JSON.stringify(f),r=buildRefundDisclosure(f);
  assert.equal(JSON.stringify(f),before);assert.ok(Object.isFrozen(r));assert.ok(Object.isFrozen(r.amounts));flags(r);
  for(const ref of [f.remittance.orders[0].orderId,f.remittance.orders[0].beneficiaryRef,
    f.remittance.funding[0].fundingRef,f.remittance.payouts[0].payoutRef,f.remittance.refunds[0].refundRef])
    assert.ok(!JSON.stringify(r).includes(ref));
});
