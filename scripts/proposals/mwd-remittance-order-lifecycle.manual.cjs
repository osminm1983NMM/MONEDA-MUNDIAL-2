'use strict';
// Proposal only. Pure synthetic order lifecycle, not integrated with App.js or a payment provider.
// The reviewed quote module is unchanged. No network, persistence, real settlement or signing.
const {reviewRemittanceQuote}=require('./mwd-parallel-financial-boundaries.manual.cjs');
const next=Object.freeze({
  QUOTED:Object.freeze(['CONFIRMED','CANCELLED','EXPIRED']),
  CONFIRMED:Object.freeze(['SIMULATED_PAID','CANCELLED']),
  SIMULATED_PAID:Object.freeze(['SIMULATED_REFUNDED']),
  CANCELLED:Object.freeze([]), EXPIRED:Object.freeze([]), SIMULATED_REFUNDED:Object.freeze([])
});
function requireId(v) {
  if(typeof v!=='string'||!v.startsWith('demo-')||v.length<21||v.length>69||/[^a-z0-9]/.test(v.slice(5)))
    throw new TypeError('synthetic identifier required');
}
function time(v) {
  if(!Number.isSafeInteger(v)||v<0)throw new TypeError('invalid clock');
}
function exactRecord(o, fields) {
  if(!o||Object.getPrototypeOf(o)!==Object.prototype)throw new TypeError('record required');
  const keys=Reflect.ownKeys(o);
  if(keys.length!==fields.length||!fields.every(k=>Object.hasOwn(o,k)))throw new TypeError('unexpected fields');
  for(const k of keys){
    const d=Object.getOwnPropertyDescriptor(o,k);
    if(!d||d.enumerable!==true||!Object.hasOwn(d,'value'))throw new TypeError('enumerable data fields only');
  }
}
// Snapshot only dense, ordinary arrays containing enumerable data properties.
// Do not invoke custom iterators, inherited indices or accessor properties.
function snapshotEvents(events) {
  if(!Array.isArray(events)||Object.getPrototypeOf(events)!==Array.prototype)
    throw new TypeError('ordinary event array required');
  const length=Object.getOwnPropertyDescriptor(events,'length').value;
  if(!Number.isSafeInteger(length)||length<0||length>32||
      Reflect.ownKeys(events).length!==length+1)
    throw new TypeError('bounded dense event list required');
  const out=[];
  for(let i=0;i<length;i++){
    const d=Object.getOwnPropertyDescriptor(events,String(i));
    if(!d||d.enumerable!==true||!Object.hasOwn(d,'value'))throw new TypeError('enumerable event data required');
    out.push(d.value);
  }
  return out;
}
function simulateOrderHistory(input) {
  exactRecord(input,['mode','orderId','beneficiaryRef','quote','createdAtMs','events']);
  if(input.mode!=='SYNTHETIC')throw new Error('synthetic mode required');
  requireId(input.orderId);requireId(input.beneficiaryRef);time(input.createdAtMs);
  if(input.orderId===input.beneficiaryRef)throw new Error('distinct order and beneficiary references');
  const q=reviewRemittanceQuote(input.quote,input.createdAtMs);
  const events=snapshotEvents(input.events);
  let state='QUOTED', last=input.createdAtMs;
  const seen=new Map();
  for(const e of events) {
    exactRecord(e,['mode','eventId','orderId','to','atMs']);
    if(e.mode!=='SYNTHETIC'||e.orderId!==input.orderId)throw new Error('event binding mismatch');
    requireId(e.eventId);time(e.atMs);
    if(typeof e.to!=='string'||!Object.hasOwn(next,e.to))throw new Error('unknown state');
    const fingerprint=JSON.stringify([e.mode,e.orderId,e.to,e.atMs]);
    if(seen.has(e.eventId)){
      if(seen.get(e.eventId)!==fingerprint)throw new Error('conflicting event replay');
      continue;
    }
    if(e.atMs<last||!next[state].includes(e.to))throw new Error('invalid state transition');
    if(state==='QUOTED'){
      if(e.to==='CONFIRMED'&&e.atMs>=q.expiresAtMs)throw new Error('expired confirmation');
      if(e.to==='EXPIRED'&&e.atMs<q.expiresAtMs)throw new Error('premature expiry');
    }
    seen.set(e.eventId,fingerprint);state=e.to;last=e.atMs;
  }
  return Object.freeze({mode:'SYNTHETIC',orderId:input.orderId,state,
    principalMinor:q.principalMinor,feeMinor:q.feeMinor,totalMinor:q.totalMinor,
    destinationMinor:q.destinationMinor,uniqueEvents:seen.size,lastEventAtMs:last,
    settlementAuthorized:false,refundAuthorized:false,providerVerified:false});
}
module.exports=Object.freeze({simulateOrderHistory});
