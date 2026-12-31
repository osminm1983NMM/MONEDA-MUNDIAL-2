'use strict';
// Manual synthetic regression proposal; not registered in a workflow.
if(process.argv.length!==3||process.argv[2]!=='MWD_REM_DRAFT_GENERATION_SYNTHETIC_AUTHORIZED')
 throw Error('Explicit isolated check authorization required');
const assert=require('node:assert/strict');
const {createRemittanceOrderSession:create,reduceRemittanceOrderSession:reduce}=require('./mwd-remittance-order-receipts.manual.cjs');
function action(s,kind,extra={}){
 const i=s.interaction;
 return {kind,expectedRevision:i.revision,expectedStep:i.step,expectedDraftRevision:i.draftRevision,
  expectedDraft:i.draft,expectedReceiptSession:s.receiptSession,locale:'es',...extra};
}
function act(s,kind,extra){return reduce(s,action(s,kind,extra));}
function edit(s,value){return act(s,'EDIT',{value});}
function roundTrip(s,value){const original=s.interaction.draft;return edit(edit(s,value),original);}
const cases=[
 ['queued advance cannot revive after an exact draft round trip',()=>{
  const s=create(),old=action(s,'ADVANCE'),t=roundTrip(s,'25');
  assert.equal(t.interaction.revision,s.interaction.revision);
  assert.equal(t.interaction.draft,s.interaction.draft);
  assert.equal(t.interaction.draftRevision,2);
  assert.equal(reduce(t,old),t);assert.equal(act(t,'ADVANCE').interaction.step,1);
 }],
 ['queued calculate cannot apply a later identical draft',()=>{
  const s=edit(create(),'25.25'),old=action(s,'CALCULATE'),t=roundTrip(s,'40.00');
  assert.equal(reduce(t,old),t);
  const fresh=act(t,'CALCULATE');assert.equal(fresh.interaction.amount,'25.25');
  assert.equal(fresh.interaction.revision,1);assert.equal(fresh.interaction.draftRevision,0);
 }],
 ['queued restore cannot act after a draft round trip',()=>{
  const s=edit(create(),'20'),old=action(s,'RESTORE'),t=roundTrip(s,'30');
  assert.equal(reduce(t,old),t);
  const fresh=act(t,'RESTORE');assert.equal(fresh.interaction.draft,'100.00');
  assert.equal(fresh.interaction.draftRevision,t.interaction.draftRevision+1);
 }],
 ['old selection preset and reset cannot overwrite a later draft generation',()=>{
  const s=create(),t=roundTrip(s,'30');
  for(const [kind,extra] of [['SELECT',{value:'expiry'}],['PRESET',{value:'25'}],['RESET',{}]])
   assert.equal(reduce(t,action(s,kind,extra)),t);
  assert.equal(act(t,'SELECT',{value:'expiry'}).interaction.scenario,'expiry');
 }],
 ['consecutive text events captured before a render remain usable',()=>{
  const s=create(),a=action(s,'EDIT',{value:'1'}),b=action(s,'EDIT',{value:'12'});
  const t=reduce(reduce(s,a),b);assert.equal(t.interaction.draft,'12');
  assert.equal(t.interaction.draftRevision,2);
  assert.equal(edit(t,'12'),t);
  const newOrder=act(t,'CALCULATE');assert.equal(reduce(newOrder,b),newOrder);
 }],
 ['old receipt save is stale after an edit followed by restoring the applied amount',()=>{
  const s=act(create(),'ADVANCE'),old=action(s,'SAVE_RECEIPT');
  const t=act(edit(s,'25'),'RESTORE'),stale=reduce(t,old);
  assert.equal(t.interaction.draft,s.interaction.draft);
  assert.equal(stale.receiptOutcome,'STALE');assert.equal(stale.receiptSession,t.receiptSession);
  const fresh=act(t,'SAVE_RECEIPT');assert.equal(fresh.receiptOutcome,'SAVED');
  assert.equal(fresh.receiptSession.records.length,1);
  assert.equal(fresh.receiptSession.records[0].settlementAuthorized,false);
 }],
 ['receipt save rejects a round trip through an equivalent decimal representation',()=>{
  const s=act(create(),'ADVANCE'),old=action(s,'SAVE_RECEIPT');
  const t=roundTrip(s,'100,00'),stale=reduce(t,old);
  assert.equal(stale.receiptOutcome,'STALE');assert.equal(stale.receiptSession,t.receiptSession);
  assert.equal(act(t,'SAVE_RECEIPT').receiptOutcome,'SAVED');
 }],
 ['draft generation never wraps and a new order resets it safely',()=>{
  const base=create();
  const capped=Object.freeze({...base,interaction:Object.freeze({...base.interaction,draftRevision:0xffffffffffff})});
  assert.equal(edit(capped,'25'),capped);assert.equal(edit(capped,'100.00'),capped);
  const next=act(capped,'PRESET',{value:'25'});
  assert.equal(next.interaction.revision,1);assert.equal(next.interaction.draftRevision,0);
  assert.equal(reduce(next,action(capped,'ADVANCE')),next);
 }]
];
for(const [index,[name,run]] of cases.entries()){run();console.log('PASS '+String(index+1).padStart(2,'0')+': '+name);}
console.log('MWD_REM_DRAFT_GENERATION_SYNTHETIC_OK: '+cases.length+'/'+cases.length+' local DEMO cases');
