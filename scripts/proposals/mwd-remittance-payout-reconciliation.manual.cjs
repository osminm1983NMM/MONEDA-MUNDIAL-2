'use strict';
// Offline proposal only. Reconcile historical synthetic HNL payouts against reviewed orders.
// A matched payout is not proof of a real settlement. Refunds and USD funding need separate review.
const {simulateOrderHistory}=require('./mwd-remittance-order-lifecycle.manual.cjs');
const {snapshotFixture}=require('./mwd-remittance-fixture-snapshot.manual.cjs');
function dataRecord(o,fields){
  if(!o||Object.getPrototypeOf(o)!==Object.prototype||Reflect.ownKeys(o).length!==fields.length||
    !fields.every(k=>Object.hasOwn(o,k)&&Object.hasOwn(Object.getOwnPropertyDescriptor(o,k),'value')))
    throw new TypeError('unexpected record');
}
function id(v){
  if(typeof v!=='string'||!/^demo-[a-z0-9]{16,64}$/.test(v))throw new TypeError('synthetic reference required');
}
function minor(v){
  if(typeof v!=='string'||!/^[1-9][0-9]{0,8}$/.test(v)||BigInt(v)>100000000n)
    throw new TypeError('invalid destination minor amount');
  return BigInt(v);
}
function reviewSyntheticPayoutBatch(batch){
  batch=snapshotFixture(batch);
  dataRecord(batch,['mode','orders','payouts']);
  if(batch.mode!=='SYNTHETIC')throw new Error('synthetic mode only');
  if(!Array.isArray(batch.orders)||!Array.isArray(batch.payouts)||
      batch.orders.length>500||batch.payouts.length>500)throw new TypeError('bounded batch required');
  const orders=new Map(),expected=new Map(),refs=new Set(),reported=new Map();
  let expectedMinor=0n,reportedMinor=0n,matchedMinor=0n,refundReviewCount=0;
  for(const input of batch.orders){
    const o=simulateOrderHistory(input);
    if(orders.has(o.orderId))throw new Error('duplicate order');
    orders.set(o.orderId,o);
    if(o.state==='SIMULATED_PAID'||o.state==='SIMULATED_REFUNDED'){
      const amount=minor(o.destinationMinor);
      expected.set(o.orderId,{amount,beneficiaryRef:input.beneficiaryRef});
      expectedMinor+=amount;
      if(o.state==='SIMULATED_REFUNDED')refundReviewCount++;
    }
  }
  for(const p of batch.payouts){
    dataRecord(p,['mode','payoutRef','orderId','beneficiaryRef','currency','amountMinor']);
    if(p.mode!=='SYNTHETIC'||p.currency!=='HNL')throw new Error('synthetic HNL evidence only');
    id(p.payoutRef);id(p.orderId);id(p.beneficiaryRef);
    if(refs.has(p.payoutRef))throw new Error('duplicate payout reference');
    refs.add(p.payoutRef);
    const amount=minor(p.amountMinor);
    reportedMinor+=amount;
    if(!reported.has(p.orderId))reported.set(p.orderId,[]);
    reported.get(p.orderId).push({amount,beneficiaryRef:p.beneficiaryRef});
  }
  const exceptions=[];
  for(const [orderId,want] of expected){
    const rows=reported.get(orderId)||[];
    if(rows.length===0)exceptions.push({orderId,code:'MISSING_PAYOUT'});
    else if(rows.length!==1)exceptions.push({orderId,code:'MULTIPLE_PAYOUTS'});
    else if(rows[0].beneficiaryRef!==want.beneficiaryRef)exceptions.push({orderId,code:'BENEFICIARY_MISMATCH'});
    else if(rows[0].amount!==want.amount)exceptions.push({orderId,code:'AMOUNT_MISMATCH'});
    else matchedMinor+=want.amount;
  }
  for(const [orderId] of reported){
    if(!expected.has(orderId))exceptions.push({orderId,code:orders.has(orderId)?'PAYOUT_WITHOUT_PAID_STATE':'UNKNOWN_ORDER'});
  }
  return Object.freeze({mode:'SYNTHETIC',currency:'HNL',orderCount:orders.size,payoutCount:refs.size,
    expectedMinor:String(expectedMinor),reportedMinor:String(reportedMinor),matchedMinor:String(matchedMinor),
    differenceMinor:String(reportedMinor-expectedMinor),payoutsMatched:exceptions.length===0,
    exceptions:Object.freeze(exceptions.map(x=>Object.freeze(x))),refundReviewCount,
    refundReconciled:false,usdFundingReconciled:false,providerVerified:false,settlementAuthorized:false});
}
module.exports=Object.freeze({reviewSyntheticPayoutBatch});
