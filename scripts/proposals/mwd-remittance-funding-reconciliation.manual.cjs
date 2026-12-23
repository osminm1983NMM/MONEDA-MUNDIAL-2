'use strict';
// Synthetic USD funding reconciliation only; no bank or provider connection.
const {simulateOrderHistory}=require('./mwd-remittance-order-lifecycle.manual.cjs');
const {snapshotFixture}=require('./mwd-remittance-fixture-snapshot.manual.cjs');
function record(o,keys){
  if(!o||Object.getPrototypeOf(o)!==Object.prototype||Reflect.ownKeys(o).length!==keys.length||!keys.every(k=>Object.hasOwn(o,k)&&Object.hasOwn(Object.getOwnPropertyDescriptor(o,k),'value')))throw new TypeError('invalid record');
}
function ref(v){if(typeof v!=='string'||!/^demo-[a-z0-9]{16,64}$/.test(v))throw new TypeError('synthetic reference required');}
function amount(v){if(typeof v!=='string'||!/^[1-9][0-9]{0,11}$/.test(v))throw new TypeError('invalid USD minor amount');return BigInt(v);}
function reviewSyntheticFunding(batch){
  batch=snapshotFixture(batch);
  record(batch,['mode','orders','funding']);
  if(batch.mode!=='SYNTHETIC'||!Array.isArray(batch.orders)||!Array.isArray(batch.funding)||batch.orders.length>500||batch.funding.length>500)throw new TypeError('bounded synthetic batch required');
  const orders=new Map(),rows=new Map(),refs=new Set(),exceptions=[];
  let expected=0n,reported=0n,matched=0n;
  for(const input of batch.orders){
    const o=simulateOrderHistory(input);
    if(orders.has(o.orderId))throw new Error('duplicate order');
    orders.set(o.orderId,o);
    if(['SIMULATED_PAID','SIMULATED_REFUNDED'].includes(o.state))expected+=amount(o.totalMinor);
  }
  for(const r of batch.funding){
    record(r,['mode','fundingRef','orderId','currency','amountMinor']);
    if(r.mode!=='SYNTHETIC'||r.currency!=='USD')throw new Error('synthetic USD only');
    ref(r.fundingRef);ref(r.orderId);
    if(refs.has(r.fundingRef))throw new Error('duplicate funding reference');
    refs.add(r.fundingRef);
    const a=amount(r.amountMinor);reported+=a;
    if(!rows.has(r.orderId))rows.set(r.orderId,[]);
    rows.get(r.orderId).push(a);
  }
  for(const [id,o] of orders){
    if(!['SIMULATED_PAID','SIMULATED_REFUNDED'].includes(o.state))continue;
    const a=rows.get(id)||[],want=amount(o.totalMinor);
    if(a.length!==1)exceptions.push({orderId:id,code:a.length?'MULTIPLE_FUNDING':'MISSING_FUNDING'});
    else if(a[0]!==want)exceptions.push({orderId:id,code:'FUNDING_AMOUNT_MISMATCH'});
    else matched+=want;
  }
  for(const [id] of rows){
    const o=orders.get(id);
    if(!o||!['SIMULATED_PAID','SIMULATED_REFUNDED'].includes(o.state))exceptions.push({orderId:id,code:o?'FUNDING_STATE_REVIEW':'UNKNOWN_ORDER'});
  }
  return Object.freeze({mode:'SYNTHETIC',currency:'USD',expectedMinor:String(expected),reportedMinor:String(reported),matchedMinor:String(matched),differenceMinor:String(reported-expected),historicalFundingMatched:exceptions.length===0,exceptions:Object.freeze(exceptions.map(Object.freeze)),refundReconciled:false,providerVerified:false,settlementAuthorized:false});
}
module.exports=Object.freeze({reviewSyntheticFunding});
