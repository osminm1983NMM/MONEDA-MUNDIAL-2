'use strict';
// One local DEMO state owns both the active order and in-memory receipts.
// No account data, persistence, network, settlement or real money.
const {createRemittanceInteraction,reduceRemittanceInteraction,SCENARIOS}=require('./mwd-remittance-interaction-state.manual.cjs');
const {parseDemoAmount,buildTrackingQuoteBundle}=require('./mwd-tracking-decimal-quote.manual.cjs');
const {buildRemittanceTracking}=require('./mwd-remittance-tracking-view.manual.cjs');
const {emptyReceiptSession,saveOrderSessionReceipt,removeSessionReceipt}=require('./mwd-remittance-receipt-session.manual.cjs');

function deriveSyntheticRemittance(interaction,locale){
 const {amount,revision,step,scenario}=interaction;
 const createdAtMs=1000,orderId='demo-order000000000000'+String(revision);
 const {quote,reviewTerms}=buildTrackingQuoteBundle(amount,createdAtMs);
 const order={mode:'SYNTHETIC',orderId,beneficiaryRef:'demo-beneficiary000000000',createdAtMs,quote,
  events:SCENARIOS[scenario].slice(0,step).map((to,i)=>({
   mode:'SYNTHETIC',eventId:'demo-event00000000000'+revision+'x'+i,orderId,to,
   atMs:to==='EXPIRED'?quote.expiresAtMs:2000+i
  }))};
 return {order,data:buildRemittanceTracking(order,locale),reviewTerms};
}
function createRemittanceOrderSession(){
 return Object.freeze({interaction:createRemittanceInteraction(),receiptSession:emptyReceiptSession(),receiptOutcome:''});
}
function patch(state,fields){return Object.freeze({...state,...fields});}
function outcome(state,receiptOutcome){
 return state.receiptOutcome===receiptOutcome?state:patch(state,{receiptOutcome});
}
function updateReceipts(state,receiptSession){
 return patch(state,{receiptSession,receiptOutcome:receiptSession.outcome});
}
function reduceRemittanceOrderSession(state,action){
 if(!action)return state;
 const {interaction,receiptSession}=state;
 if(['SAVE_RECEIPT','REMOVE_RECEIPT','CLEAR_RECEIPTS'].includes(action.kind)){
  // The exact session seen by a rendered control is its optimistic lock.
  // Ignore a queued action after another operation changed that session.
  if(action.expectedReceiptSession!==receiptSession)return outcome(state,'STALE');
  if(action.kind==='REMOVE_RECEIPT')
   return updateReceipts(state,removeSessionReceipt(receiptSession,action.orderId));
  if(action.kind==='CLEAR_RECEIPTS')
   return updateReceipts(state,emptyReceiptSession());
  if(action.expectedRevision!==interaction.revision||action.expectedStep!==interaction.step||
     action.expectedDraftRevision!==interaction.draftRevision||
     action.expectedDraft!==interaction.draft)return outcome(state,'STALE');
  const applied=parseDemoAmount(interaction.amount),draft=parseDemoAmount(interaction.draft);
  if(applied===null||draft===null||applied!==draft||interaction.step===0||
     !['es','en'].includes(action.locale))return outcome(state,'REJECTED');
  try {
   // Never accept a caller-supplied order/view: rebuild both at commit time.
   const {order,data}=deriveSyntheticRemittance(interaction,action.locale);
   return updateReceipts(state,saveOrderSessionReceipt(receiptSession,order,data,action.locale));
  } catch {
   return outcome(state,'REJECTED');
  }
 }
 const next=reduceRemittanceInteraction(interaction,action);
 return next===interaction?state:patch(state,{interaction:next,receiptOutcome:''});
}
module.exports=Object.freeze({deriveSyntheticRemittance,createRemittanceOrderSession,reduceRemittanceOrderSession});
