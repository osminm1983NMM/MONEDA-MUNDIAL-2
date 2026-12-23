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
  if(typeof v!=='string'||!/^demo-[a-z0-9]{16,64}$/.test(v))throw new TypeError('synthetic identifier required');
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
    if(!d||!Object.hasOwn(d,'value'))throw new TypeError('data fields only');
  }
}
function simulateOrderHistory(input) {
  exactRecord(input,['mode','orderId','beneficiaryRef','quote','createdAtMs','events']);
  if(input.mode!=='SYNTHETIC')throw new Error('synthetic mode required');
  requireId(input.orderId);requireId(input.beneficiaryRef);time(input.createdAtMs);
  if(input.orderId===input.beneficiaryRef)throw new Error('distinct order and beneficiary references');
  const q=reviewRemittanceQuote(input.quote,input.createdAtMs);
  if(!Array.isArray(input.events)||input.events.length>32)throw new TypeError('bounded event list required');
  let state='QUOTED', last=input.createdAtMs;
  const seen=new Map();
  for(const e of input.events) {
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
