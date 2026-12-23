'use strict';
// Historical synthetic USD refund review; policy fixture assumes full original charge.
const {simulateOrderHistory}=require('./mwd-remittance-order-lifecycle.manual.cjs');
const {snapshotFixture}=require('./mwd-remittance-fixture-snapshot.manual.cjs');
function exact(o,keys){if(!o||Object.getPrototypeOf(o)!==Object.prototype||Reflect.ownKeys(o).length!==keys.length||!keys.every(k=>Object.hasOwn(o,k)&&Object.hasOwn(Object.getOwnPropertyDescriptor(o,k),'value')))throw new TypeError('invalid record');}
function ref(v){if(typeof v!=='string'||!/^demo-[a-z0-9]{16,64}$/.test(v))throw new TypeError('synthetic reference required');}
function amount(v){if(typeof v!=='string'||!/^[1-9][0-9]{0,11}$/.test(v))throw new TypeError('invalid minor amount');return BigInt(v);}
function reviewSyntheticRefunds(b){
  b=snapshotFixture(b);
  exact(b,['mode','policy','orders','refunds']);
  if(b.mode!=='SYNTHETIC'||b.policy!=='FIXTURE_FULL_CHARGE'||!Array.isArray(b.orders)||!Array.isArray(b.refunds)||b.orders.length>500||b.refunds.length>500)throw new TypeError('bounded fixture required');
  const orders=new Map(),rows=new Map(),refs=new Set(),exceptions=[];
  let expected=0n,reported=0n,matched=0n;
  for(const input of b.orders){const o=simulateOrderHistory(input);if(orders.has(o.orderId))throw Error('duplicate order');orders.set(o.orderId,o);if(o.state==='SIMULATED_REFUNDED')expected+=amount(o.totalMinor);}
  for(const r of b.refunds){exact(r,['mode','refundRef','orderId','currency','amountMinor']);if(r.mode!=='SYNTHETIC'||r.currency!=='USD')throw Error('synthetic USD only');ref(r.refundRef);ref(r.orderId);if(refs.has(r.refundRef))throw Error('duplicate refund');refs.add(r.refundRef);const a=amount(r.amountMinor);reported+=a;if(!rows.has(r.orderId))rows.set(r.orderId,[]);rows.get(r.orderId).push(a);}
  for(const [id,o] of orders){if(o.state!=='SIMULATED_REFUNDED')continue;const a=rows.get(id)||[],want=amount(o.totalMinor);if(a.length!==1)exceptions.push({orderId:id,code:a.length?'MULTIPLE_REFUNDS':'MISSING_REFUND'});else if(a[0]!==want)exceptions.push({orderId:id,code:'REFUND_AMOUNT_MISMATCH'});else matched+=want;}
  for(const [id] of rows){const o=orders.get(id);if(!o||o.state!=='SIMULATED_REFUNDED')exceptions.push({orderId:id,code:o?'REFUND_STATE_MISMATCH':'UNKNOWN_ORDER'});}
  return Object.freeze({mode:'SYNTHETIC',currency:'USD',expectedMinor:String(expected),reportedMinor:String(reported),matchedMinor:String(matched),differenceMinor:String(reported-expected),fixtureRefundsMatched:exceptions.length===0,exceptions:Object.freeze(exceptions.map(Object.freeze)),refundPolicyVerified:false,providerVerified:false,refundAuthorized:false,settlementAuthorized:false});
}
module.exports=Object.freeze({reviewSyntheticRefunds});
