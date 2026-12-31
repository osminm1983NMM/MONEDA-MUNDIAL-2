'use strict';
// Local DEMO interaction reducer. No network, wallet, persistence or settlement.
// A rendered button is bound to the order revision, draft generation and state step.
// A draft may return to the same text; its generation cannot return within an order.
// Stale/duplicate controls must not progress a newly selected quote.
const {parseDemoAmount,formatDemoMinor}=require('./mwd-tracking-decimal-quote.manual.cjs');
const MAX_REVISION=0xffffffffffff;
const SCENARIOS=Object.freeze({
 delivery:Object.freeze(['CONFIRMED','SIMULATED_PAID','SIMULATED_REFUNDED']),
 cancel:Object.freeze(['CANCELLED']),
 cancelAfterConfirm:Object.freeze(['CONFIRMED','CANCELLED']),
 expiry:Object.freeze(['EXPIRED'])
});
const PRESETS=Object.freeze(['25','50','100','200','500']);
function createRemittanceInteraction(){
 return Object.freeze({amount:'100.00',draft:'100.00',revision:0,draftRevision:0,step:0,scenario:'delivery'});
}
function withState(state,patch){return Object.freeze({...state,...patch});}
function pending(state){
 const applied=parseDemoAmount(state.amount),edited=parseDemoAmount(state.draft);
 return applied===null||edited===null||edited!==applied;
}
function freshOrder(state,patch){
 if(state.revision>=MAX_REVISION)return state;
 return withState(state,{...patch,step:0,revision:state.revision+1,draftRevision:0});
}
function withDraft(state,draft){
 if(draft===state.draft||state.draftRevision>=MAX_REVISION)return state;
 return withState(state,{draft,draftRevision:state.draftRevision+1});
}
function apply(state,text){
 const minor=parseDemoAmount(text);
 if(minor===null)return state;
 const normalized=formatDemoMinor(minor);
 if(minor!==parseDemoAmount(state.amount))
  return freshOrder(state,{amount:normalized,draft:normalized});
 return withDraft(state,normalized);
}
function reduceRemittanceInteraction(state,action){
 // State is created exclusively by this reducer; no external/hosted data.
 if(!action||action.expectedRevision!==state.revision)return state;
 // TextInput may deliver consecutive keystrokes before a render commits. Do not
 // drop those edits, but never let an old rendered button act on a newer draft.
 if(action.kind!=='EDIT'&&action.expectedDraftRevision!==state.draftRevision)return state;
 switch(action.kind){
 case 'EDIT':
  if(typeof action.value!=='string'||action.value.length>12||action.value===state.draft)return state;
  return withDraft(state,action.value);
 case 'RESTORE':
  if(action.expectedDraft!==state.draft||!pending(state))return state;
  return withDraft(state,state.amount);
 case 'CALCULATE':
  if(action.expectedStep!==state.step||action.expectedDraft!==state.draft||!pending(state))return state;
  return apply(state,state.draft);
 case 'PRESET':
  if(action.expectedStep!==state.step||!PRESETS.includes(action.value))return state;
  return apply(state,action.value);
 case 'SELECT':
  if(action.expectedStep!==state.step||pending(state)||!Object.hasOwn(SCENARIOS,action.value))return state;
  return freshOrder(state,{scenario:action.value});
 case 'ADVANCE':
  if(action.expectedStep!==state.step||pending(state)||state.step>=SCENARIOS[state.scenario].length)return state;
  return withState(state,{step:state.step+1});
 case 'RESET':
  if(action.expectedStep!==state.step)return state;
  return freshOrder(state,{draft:state.amount});
 default:
  return state;
 }
}
module.exports=Object.freeze({createRemittanceInteraction,reduceRemittanceInteraction,SCENARIOS});
