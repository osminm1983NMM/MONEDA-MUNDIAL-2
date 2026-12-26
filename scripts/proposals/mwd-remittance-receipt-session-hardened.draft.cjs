'use strict';
// Temporary synthetic receipts only. No database, disk, network, real settlement,
// payment instructions, or account authorization. Full capacity never evicts a record.
const MAX_RECEIPTS=20;
const statusSet=new Set(['CONFIRMED','SIMULATED_PAID','SIMULATED_REFUNDED','CANCELLED','EXPIRED']);
const successors=Object.freeze({
 CONFIRMED:Object.freeze(['SIMULATED_PAID','SIMULATED_REFUNDED','CANCELLED']),
 SIMULATED_PAID:Object.freeze(['SIMULATED_REFUNDED']),
 SIMULATED_REFUNDED:Object.freeze([]),CANCELLED:Object.freeze([]),EXPIRED:Object.freeze([])
});
const fields=['principalMinor','feeMinor','totalMinor','destinationMinor'];
const eventCounts=Object.freeze({CONFIRMED:[1],SIMULATED_PAID:[2],SIMULATED_REFUNDED:[3],CANCELLED:[1,2],EXPIRED:[1]});
function validId(value){return typeof value==='string'&&value.trim()===value&&/^demo-[a-z0-9]{16,64}$/.test(value);}
function minor(value){
 if(typeof value!=='string'||value.trim()!==value||!/^(0|[1-9][0-9]{0,8})$/.test(value))throw new TypeError('invalid amount');
 const amount=BigInt(value);
 if(amount>100000000n)throw new RangeError('amount outside fixture boundary');
 return amount;
}
function snapshot(view){
 if(!view||view.mode!=='SYNTHETIC'||!validId(view.orderId)||!statusSet.has(view.status)||
    view.sourceCurrency!=='USD'||view.destinationCurrency!=='HNL'||
    view.settlementAuthorized!==false||view.refundAuthorized!==false||view.providerVerified!==false||
    !Number.isSafeInteger(view.uniqueEvents)||!eventCounts[view.status].includes(view.uniqueEvents)||
    !Number.isSafeInteger(view.lastEventAtMs)||view.lastEventAtMs<0)throw new TypeError('not an eligible synthetic receipt');
 const principal=minor(view.principalMinor),fee=minor(view.feeMinor),total=minor(view.totalMinor),destination=minor(view.destinationMinor);
 if(principal<100n||principal>100000n||fee!==200n||destination!==principal*25n||principal+fee!==total)throw new Error('quote mismatch');
 return Object.freeze({mode:'SYNTHETIC',orderId:view.orderId,status:view.status,sourceCurrency:'USD',destinationCurrency:'HNL',
  principalMinor:view.principalMinor,feeMinor:view.feeMinor,totalMinor:view.totalMinor,destinationMinor:view.destinationMinor,
  uniqueEvents:view.uniqueEvents,lastEventAtMs:view.lastEventAtMs,settlementAuthorized:false,refundAuthorized:false,providerVerified:false});
}
function state(records,outcome){return Object.freeze({records:Object.freeze(records),outcome});}
function emptyReceiptSession(){return state([],'');}
function saveSessionReceipt(session,view){
 let record;
 try{record=snapshot(view);}catch{return state([...session.records],'REJECTED');}
 const old=session.records.find(item=>item.orderId===record.orderId);
 if(old){
  if(fields.some(key=>old[key]!==record[key])||record.uniqueEvents<old.uniqueEvents||record.lastEventAtMs<old.lastEventAtMs)
   return state([...session.records],'REJECTED');
  if(old.uniqueEvents===record.uniqueEvents){
   return state([...session.records],old.status===record.status&&old.lastEventAtMs===record.lastEventAtMs?'UNCHANGED':'REJECTED');
  }
  if(!successors[old.status].includes(record.status))return state([...session.records],'REJECTED');
  // A direct CONFIRMED -> REFUNDED snapshot must include delivery in between.
  if(old.status==='CONFIRMED'&&record.status==='SIMULATED_REFUNDED'&&record.uniqueEvents-old.uniqueEvents<2)
   return state([...session.records],'REJECTED');
  return state([record,...session.records.filter(item=>item.orderId!==record.orderId)],'UPDATED');
 }
 if(session.records.length>=MAX_RECEIPTS)return state([...session.records],'FULL');
 return state([record,...session.records],'SAVED');
}
function removeSessionReceipt(session,orderId){
 if(!validId(orderId)||!session.records.some(item=>item.orderId===orderId))return state([...session.records],'REJECTED');
 return state(session.records.filter(item=>item.orderId!==orderId),'REMOVED');
}
module.exports=Object.freeze({MAX_RECEIPTS,emptyReceiptSession,saveSessionReceipt,removeSessionReceipt});
