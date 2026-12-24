'use strict';
// Draft only. No execution without explicit owner approval. Pure synthetic fixtures.
if(process.argv.length!==3||process.argv[2]!=='MWD_FX_BATCH_12_AUTHORIZED')
  throw new Error('Explicit owner authorization required');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {reviewFxBatch:review}=require('./mwd-remittance-fx-batch-reconciliation.manual.cjs');
const NOW=1700000000000;
const id=(kind,n)=>'demo-'+kind+String(n).padStart(16,'0');
function order(n,state='PAID'){
  const orderId=id('order',n),beneficiaryRef=id('beneficiary',n);
  const events=[];
  const add=(to)=>events.push({mode:'SYNTHETIC',eventId:id('event',n*10+events.length),orderId,to,atMs:NOW+events.length+1});
  if(state!=='QUOTED'){add('CONFIRMED');add('SIMULATED_PAID');}
  if(state==='REFUNDED')add('SIMULATED_REFUNDED');
  return {mode:'SYNTHETIC',orderId,beneficiaryRef,createdAtMs:NOW,
    fxQuote:{mode:'SYNTHETIC',principalMinor:'10000',feeMinor:'200',rateNumerator:'25',rateDenominator:'1',expiresAtMs:NOW+60000},events};
}
function fixture(states=['PAID']){
  const b={mode:'SYNTHETIC',policy:'FIXTURE_FULL_CHARGE',orders:[],funding:[],payouts:[],refunds:[]};
  states.forEach((state,i)=>{
    const n=i+1,o=order(n,state);b.orders.push(o);
    if(state==='QUOTED')return;
    b.funding.push({mode:'SYNTHETIC',fundingRef:id('funding',n),orderId:o.orderId,currency:'USD',amountMinor:'10200'});
    b.payouts.push({mode:'SYNTHETIC',payoutRef:id('payout',n),orderId:o.orderId,beneficiaryRef:o.beneficiaryRef,currency:'HNL',amountMinor:'250000'});
    if(state==='REFUNDED')b.refunds.push({mode:'SYNTHETIC',refundRef:id('refund',n),orderId:o.orderId,currency:'USD',amountMinor:'10200'});
  });
  return b;
}
function blocked(b){const r=review(b);assert.equal(r.status,'REVIEW_REQUIRED');assert.equal(r.amounts,null);return r;}
test('01 matched paid order keeps USD and HNL distinct',()=>{
  const r=review(fixture());assert.equal(r.status,'FIXTURE_MATCH');
  assert.deepEqual(r.amounts,{usdNetReportedMinor:'10200',hnlHistoricalGrossPayoutMinor:'250000'});
});
test('02 refunded USD reduces net but not historical gross HNL',()=>{
  const r=review(fixture(['PAID','REFUNDED']));assert.equal(r.status,'FIXTURE_MATCH');
  assert.deepEqual(r.amounts,{usdNetReportedMinor:'10200',hnlHistoricalGrossPayoutMinor:'500000'});
  assert.equal(r.hnlRecoveryVerified,false);
});
test('03 unpaid quote needs no funding payout or refund',()=>{
  const r=review(fixture(['QUOTED']));assert.equal(r.status,'FIXTURE_MATCH');
  assert.deepEqual(r.amounts,{usdNetReportedMinor:'0',hnlHistoricalGrossPayoutMinor:'0'});
});
test('04 missing funding suppresses all amounts across orders',()=>{
  const b=fixture(['PAID','PAID']);b.funding.pop();blocked(b);
});
test('05 incorrect payout suppresses totals',()=>{
  const b=fixture();b.payouts[0].amountMinor='249999';blocked(b);
});
test('06 beneficiary mismatch suppresses totals',()=>{
  const b=fixture();b.payouts[0].beneficiaryRef=id('other',2);blocked(b);
});
test('07 refund mismatch or missing refund suppresses totals',()=>{
  const b=fixture(['REFUNDED']);b.refunds[0].amountMinor='10199';blocked(b);
  b.refunds=[];blocked(b);
});
test('08 duplicate event between orders blocks aggregates despite matched legs',()=>{
  const b=fixture(['PAID','PAID']);b.orders[1].events[0].eventId=b.orders[0].events[0].eventId;
  const r=blocked(b);assert.equal(r.eventIntegrityMatched,false);assert.equal(r.historicalRecordsMatched,true);
});
test('09 same-order identical event retry remains idempotent',()=>{
  const b=fixture();b.orders[0].events.push({...b.orders[0].events[0]});
  const r=review(b);assert.equal(r.status,'FIXTURE_MATCH');assert.equal(r.eventIntegrityMatched,true);
});
test('10 duplicate order and duplicate funding evidence rejected',()=>{
  const b=fixture();b.orders.push(structuredClone(b.orders[0]));assert.throws(()=>review(b));
  const c=fixture();c.funding.push({...c.funding[0]});assert.throws(()=>review(c));
});
test('11 live mode, forged totals and oversized batch rejected',()=>{
  const b=fixture();b.mode='LIVE';assert.throws(()=>review(b));
  const c=fixture();c.orders[0].fxQuote.totalMinor='1';assert.throws(()=>review(c));
  assert.throws(()=>review(fixture(Array(33).fill('QUOTED'))));
});
test('12 immutable output omits references and never authorizes money',()=>{
  const b=fixture(['REFUNDED']);const before=JSON.stringify(b),r=review(b);
  assert.equal(JSON.stringify(b),before);assert.ok(Object.isFrozen(r));assert.ok(Object.isFrozen(r.amounts));
  for(const x of [b.orders[0].orderId,b.orders[0].beneficiaryRef,b.funding[0].fundingRef,b.payouts[0].payoutRef,b.refunds[0].refundRef])
    assert.equal(JSON.stringify(r).includes(x),false);
  for(const key of ['providerVerified','fxRateVerified','quoteAuthenticityVerified','refundPolicyVerified','hnlRecoveryVerified','settlementAuthorized','refundAuthorized','fundingAuthorized','payoutAuthorized','receiptIssued','realMoneyEnabled','networkEnabled','persistenceEnabled'])assert.equal(r[key],false);
});
