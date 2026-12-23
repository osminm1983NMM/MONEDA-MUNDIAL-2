'use strict';
// Synthetic regression cases only. No network, device, database or financial actions.
if(process.argv.length!==3||process.argv[2]!=='MWD_REMITTANCE_SUPPORT_16_AUTHORIZED')
  throw new Error('Explicit owner authorization required');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {buildSupportView}=require('./mwd-remittance-support-view.manual.cjs');
const {createDemoFixture}=require('./mwd-offline-financial-fixture.manual.cjs');
const make=()=>{
  const batch=createDemoFixture().remittance;
  return {mode:'SYNTHETIC',orderId:batch.orders[0].orderId,batch};
};
const issue=(leg,code)=>({leg,code});
test('01 complete refunded history is a historical fixture match',()=>{
  const v=buildSupportView(make());
  assert.equal(v.evidenceStatus,'HISTORICAL_FIXTURE_MATCH');
  assert.equal(v.orderState,'SIMULATED_REFUNDED');
  assert.equal(v.notice,'DEMO — NO ES COMPROBANTE DE PAGO');
  assert.deepEqual(v.issues,[]);
});
test('02 separate currencies and exact integer minor units',()=>{
  assert.deepEqual(buildSupportView(make()).quote,{
    sourceCurrency:'USD',destinationCurrency:'HNL',principalMinor:'10000',
    feeMinor:'200',totalMinor:'10200',destinationMinor:'250000'
  });
});
test('03 paid history without refund',()=>{
  const q=make();q.batch.orders[0].events.pop();q.batch.refunds=[];
  const v=buildSupportView(q);
  assert.equal(v.orderState,'SIMULATED_PAID');
  assert.equal(v.evidenceStatus,'HISTORICAL_FIXTURE_MATCH');
});
test('04 confirmed order without settlement history',()=>{
  const q=make();q.batch.orders[0].events=q.batch.orders[0].events.slice(0,1);
  q.batch.funding=[];q.batch.payouts=[];q.batch.refunds=[];
  const v=buildSupportView(q);
  assert.equal(v.orderState,'CONFIRMED');
  assert.equal(v.evidenceStatus,'NO_HISTORICAL_SETTLEMENT_EXPECTED');
});
test('05 missing funding',()=>{
  const q=make();q.batch.funding=[];
  const v=buildSupportView(q);
  assert.equal(v.evidenceStatus,'ORDER_REVIEW_REQUIRED');
  assert.deepEqual(v.issues,[issue('USD_FUNDING','MISSING_FUNDING')]);
});
test('06 incorrect funding amount',()=>{
  const q=make();q.batch.funding[0].amountMinor='10201';
  assert.deepEqual(buildSupportView(q).issues,[issue('USD_FUNDING','FUNDING_AMOUNT_MISMATCH')]);
});
test('07 wrong payout beneficiary',()=>{
  const q=make();q.batch.payouts[0].beneficiaryRef='demo-zzzzzzzzzzzzzzzz';
  assert.deepEqual(buildSupportView(q).issues,[issue('HNL_PAYOUT','BENEFICIARY_MISMATCH')]);
});
test('08 incorrect payout amount',()=>{
  const q=make();q.batch.payouts[0].amountMinor='249999';
  assert.deepEqual(buildSupportView(q).issues,[issue('HNL_PAYOUT','AMOUNT_MISMATCH')]);
});
test('09 missing refund',()=>{
  const q=make();q.batch.refunds=[];
  assert.deepEqual(buildSupportView(q).issues,[issue('USD_REFUND','MISSING_REFUND')]);
});
test('10 all three legs retain independent exceptions',()=>{
  const q=make();q.batch.funding=[];q.batch.payouts=[];q.batch.refunds=[];
  assert.deepEqual(buildSupportView(q).issues,[
    issue('USD_FUNDING','MISSING_FUNDING'),issue('HNL_PAYOUT','MISSING_PAYOUT'),
    issue('USD_REFUND','MISSING_REFUND')
  ]);
});
test('11 unrelated inconsistency prevents positive batch result',()=>{
  const q=make();q.batch.funding.push({...q.batch.funding[0],
    fundingRef:'demo-1111111111111111',orderId:'demo-2222222222222222'});
  const v=buildSupportView(q);
  assert.equal(v.evidenceStatus,'BATCH_REVIEW_REQUIRED');
  assert.deepEqual(v.issues,[]);
});
test('12 unknown synthetic order is rejected',()=>{
  const q=make();q.orderId='demo-3333333333333333';
  assert.throws(()=>buildSupportView(q),/not found/);
});
test('13 non-synthetic mode and extra input fields rejected',()=>{
  const q=make();
  assert.throws(()=>buildSupportView({...q,mode:'LIVE'}));
  assert.throws(()=>buildSupportView({...q,providerToken:'fixture'}));
});
test('14 accessor not executed',()=>{
  const q=make();let invoked=false;
  Object.defineProperty(q,'batch',{get(){invoked=true;return {};}});
  assert.throws(()=>buildSupportView(q));assert.equal(invoked,false);
});
test('15 output is immutable and omits private references',()=>{
  const q=make();q.batch.payouts=[];const v=buildSupportView(q);
  for(const object of [v,v.quote,v.issues,...v.issues])assert.ok(Object.isFrozen(object));
  const s=JSON.stringify(v);
  for(const k of ['beneficiaryRef','providerRef','fundingRef','payoutRef','refundRef'])
    assert.ok(!s.includes(k));
  assert.ok(!s.includes(q.batch.orders[0].beneficiaryRef));
});
test('16 all financial authorizations remain disabled',()=>{
  const v=buildSupportView(make());
  for(const k of ['providerVerified','fxVerified','refundPolicyVerified',
    'hnlRecoveryVerified','settlementAuthorized','refundAuthorized',
    'receiptIssued','realMoneyEnabled'])assert.equal(v[k],false,k);
});
