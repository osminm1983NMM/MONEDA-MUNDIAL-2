'use strict';
// Temporary synthetic receipts only. No database, disk, network, real settlement,
// payment instructions, or account authorization. Full capacity never evicts a record.
const {snapshotFixture}=require('./mwd-remittance-fixture-snapshot.manual.cjs');
const {snapshotSyntheticRecord}=require('./mwd-parallel-financial-boundaries.manual.cjs');
const {buildTrackingQuote,formatDemoMinor}=require('./mwd-tracking-decimal-quote.manual.cjs');
const {buildRemittanceTracking}=require('./mwd-remittance-tracking-view.manual.cjs');
const MAX_RECEIPTS=20;
const statusSet=new Set(['CONFIRMED','SIMULATED_PAID','SIMULATED_REFUNDED','CANCELLED','EXPIRED']);
const terminalSet=new Set(['SIMULATED_REFUNDED','CANCELLED','EXPIRED']);
const outcomes=new Set(['','SAVED','UPDATED','UNCHANGED','FULL','REJECTED','REMOVED']);
const successors=Object.freeze({
 CONFIRMED:Object.freeze(['SIMULATED_PAID','SIMULATED_REFUNDED','CANCELLED']),
 SIMULATED_PAID:Object.freeze(['SIMULATED_REFUNDED']),
 SIMULATED_REFUNDED:Object.freeze([]),CANCELLED:Object.freeze([]),EXPIRED:Object.freeze([])
});
const amountFields=['principalMinor','feeMinor','totalMinor','destinationMinor'];
const receiptFields=['mode','orderId','status','sourceCurrency','destinationCurrency',...amountFields,
 'uniqueEvents','lastEventAtMs','settlementAuthorized','refundAuthorized','providerVerified'];
const viewFields=[...receiptFields,'banner','statusLabel','terminal'];
const eventCounts=Object.freeze({CONFIRMED:[1],SIMULATED_PAID:[2],SIMULATED_REFUNDED:[3],CANCELLED:[1,2],EXPIRED:[1]});
function validId(value){return typeof value==='string'&&value.startsWith('demo-')&&value.length>=21&&
 value.length<=69&&!/[^a-z0-9]/.test(value.slice(5));}
function sameFields(a,b,fields){return fields.every(k=>a[k]===b[k]);}
function snapshot(view,stored=false){
 const v=snapshotSyntheticRecord(view,stored?receiptFields:viewFields);
 if(v.mode!=='SYNTHETIC'||!validId(v.orderId)||!statusSet.has(v.status)||
    v.sourceCurrency!=='USD'||v.destinationCurrency!=='HNL'||
    v.settlementAuthorized!==false||v.refundAuthorized!==false||v.providerVerified!==false||
    !Number.isSafeInteger(v.uniqueEvents)||!eventCounts[v.status].includes(v.uniqueEvents)||
    !Number.isSafeInteger(v.lastEventAtMs)||v.lastEventAtMs<0||
    (!stored&&(v.terminal!==terminalSet.has(v.status)||typeof v.banner!=='string'||typeof v.statusLabel!=='string')))
  throw new TypeError('not an eligible synthetic receipt');
 // Use exactly the canonical tracking quote policy, not duplicated rates or fees.
 const canonical=buildTrackingQuote(formatDemoMinor(v.principalMinor),0);
 if(!sameFields(v,canonical,[...amountFields,'sourceCurrency','destinationCurrency']))
  throw new Error('quote mismatch');
 return Object.freeze(Object.fromEntries(receiptFields.map(k=>[k,v[k]])));
}
function boundReceipt(input,displayedView,locale){
 // Deep-copy only bounded plain fixture data before rebuilding the lifecycle.
 const order=snapshotFixture(input);
 const actual=buildRemittanceTracking(order,locale);
 const canonical=buildTrackingQuote(formatDemoMinor(actual.principalMinor),order.createdAtMs);
 if(!sameFields(order.quote,canonical,Object.keys(canonical)))throw new Error('order quote mismatch');
 if(displayedView!==null){
  const displayed=snapshotSyntheticRecord(displayedView,viewFields);
  if(!sameFields(displayed,actual,viewFields))throw new Error('displayed receipt and order mismatch');
 }
 const receipt=snapshot(actual);
 // The lifecycle validated replay identity. Collapse identical replays so a
 // receipt binds the unique historical sequence, not transport duplicates.
 const seen=new Set(),events=[];
 for(const event of order.events){
  if(seen.has(event.eventId))continue;
  seen.add(event.eventId);events.push(Object.freeze(event));
 }
 if(events.length!==receipt.uniqueEvents)throw new Error('receipt event count mismatch');
 const orderSnapshot=Object.freeze({...order,quote:Object.freeze(order.quote),events:Object.freeze(events)});
 return Object.freeze({...receipt,orderSnapshot});
}
function checkedSession(session){
 const s=snapshotFixture(session);
 const normalized=snapshotSyntheticRecord(s,['records','outcome']);
 if(!Array.isArray(normalized.records)||normalized.records.length>MAX_RECEIPTS||!outcomes.has(normalized.outcome))
  throw new TypeError('invalid receipt session');
 const seen=new Set(),records=[];
 for(const raw of normalized.records){
  const bound=Object.prototype.hasOwnProperty.call(raw,'orderSnapshot');
  let record;
  if(bound){
   const fields=[...receiptFields,'orderSnapshot'];
   const prior=snapshotSyntheticRecord(raw,fields);
   record=boundReceipt(prior.orderSnapshot,null,'es');
   if(!sameFields(prior,record,receiptFields))throw new Error('stored receipt does not match order history');
  }else record=snapshot(raw,true);
  if(seen.has(record.orderId)||(records.length>0&&
     Object.prototype.hasOwnProperty.call(records[0],'orderSnapshot')!==bound))
   throw new Error('duplicate or mixed receipt history');
  seen.add(record.orderId);records.push(record);
 }
 return records;
}
function state(records,outcome){return Object.freeze({records:Object.freeze(records),outcome});}
function emptyReceiptSession(){return state([],'');}
function extendsHistory(old,next){
 const a=old.orderSnapshot,b=next.orderSnapshot;
 if(!a||!b||!sameFields(a,b,['mode','orderId','beneficiaryRef','createdAtMs'])||
    !sameFields(a.quote,b.quote,Object.keys(a.quote))||b.events.length<a.events.length)
  return false;
 return a.events.every((event,i)=>sameFields(event,b.events[i],['mode','eventId','orderId','to','atMs']));
}
function upsert(records,record){
 const isBound=Object.prototype.hasOwnProperty.call(record,'orderSnapshot');
 if(records.length&&Object.prototype.hasOwnProperty.call(records[0],'orderSnapshot')!==isBound)
  return state(records,'REJECTED');
 const old=records.find(item=>item.orderId===record.orderId);
 if(old){
  if(!sameFields(old,record,amountFields)||record.uniqueEvents<old.uniqueEvents||
     record.lastEventAtMs<old.lastEventAtMs||(isBound&&!extendsHistory(old,record)))
   return state(records,'REJECTED');
  if(old.uniqueEvents===record.uniqueEvents)
   return state(records,old.status===record.status&&old.lastEventAtMs===record.lastEventAtMs?'UNCHANGED':'REJECTED');
  if(!successors[old.status].includes(record.status))return state(records,'REJECTED');
  // A direct CONFIRMED -> REFUNDED snapshot must include delivery in between.
  if(old.status==='CONFIRMED'&&record.status==='SIMULATED_REFUNDED'&&record.uniqueEvents-old.uniqueEvents<2)
   return state(records,'REJECTED');
  return state([record,...records.filter(item=>item.orderId!==record.orderId)],'UPDATED');
 }
 if(records.length>=MAX_RECEIPTS)return state(records,'FULL');
 return state([record,...records],'SAVED');
}
// Kept for historical view-only DEMO fixtures; never used by the new candidate.
function saveSessionReceipt(session,view){
 const records=checkedSession(session);
 let record;
 try{record=snapshot(view);}catch{return state(records,'REJECTED');}
 return upsert(records,record);
}
// Current candidate: require matching displayed quote, validated order lifecycle
// and append-only event history. Still synthetic, never independent evidence.
function saveOrderSessionReceipt(session,order,view,locale){
 const records=checkedSession(session);
 let record;
 try{
  if(!view)throw new Error('displayed order view required');
  record=boundReceipt(order,view,locale);
 }catch{return state(records,'REJECTED');}
 return upsert(records,record);
}
function removeSessionReceipt(session,orderId){
 const records=checkedSession(session);
 if(!validId(orderId)||!records.some(item=>item.orderId===orderId))return state(records,'REJECTED');
 return state(records.filter(item=>item.orderId!==orderId),'REMOVED');
}
module.exports=Object.freeze({MAX_RECEIPTS,emptyReceiptSession,saveSessionReceipt,saveOrderSessionReceipt,removeSessionReceipt});
