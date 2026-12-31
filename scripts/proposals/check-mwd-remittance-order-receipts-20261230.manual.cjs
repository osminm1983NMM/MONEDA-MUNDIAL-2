'use strict';
// Prepared manual checks only. No active workflow calls this file.
if(process.argv.length!==3||process.argv[2]!=='MWD_REM_RECEIPT_ATOMIC_SYNTHETIC_AUTHORIZED')
 throw Error('Explicit isolated check authorization required');
const assert=require('node:assert/strict');
const {deriveSyntheticRemittance:derive,createRemittanceOrderSession:create,reduceRemittanceOrderSession:reduce}=require('./mwd-remittance-order-receipts.manual.cjs');
function action(s,kind,extra={}){
 return {kind,expectedRevision:s.interaction.revision,expectedStep:s.interaction.step,
  expectedDraft:s.interaction.draft,expectedDraftRevision:s.interaction.draftRevision,expectedReceiptSession:s.receiptSession,locale:'es',...extra};
}
function act(s,kind,extra){return reduce(s,action(s,kind,extra));}
function confirmed(){return act(create(),'ADVANCE');}
function saved(){return act(confirmed(),'SAVE_RECEIPT');}
function blocked(before,after,expected){
 assert.equal(after.receiptSession,before.receiptSession);
 assert.equal(after.receiptOutcome,expected);
}
const cases=[
 ['no receipt exists for an unconfirmed quote',()=>{
  const s=create();blocked(s,act(s,'SAVE_RECEIPT'),'REJECTED');
 }],
 ['save uses the current canonical order and never caller-supplied data',()=>{
  const s=confirmed(),expected=derive(s.interaction,'es');
  const t=act(s,'SAVE_RECEIPT',{order:{orderId:'external'},data:{status:'SIMULATED_PAID'}});
  assert.equal(t.receiptOutcome,'SAVED');assert.equal(t.receiptSession.records.length,1);
  const r=t.receiptSession.records[0];assert.equal(r.orderId,expected.data.orderId);
  assert.equal(r.totalMinor,expected.data.totalMinor);assert.equal(r.status,'CONFIRMED');
  assert.equal(r.providerVerified,false);assert.equal(r.settlementAuthorized,false);
  assert.equal(r.refundAuthorized,false);assert(Object.isFrozen(t));assert(Object.isFrozen(r));
 }],
 ['unapplied or invalid amount blocks save even if the order was confirmed',()=>{
  for(const value of ['20.01','0','invalid']){
   const s=act(confirmed(),'EDIT',{value});blocked(s,act(s,'SAVE_RECEIPT'),'REJECTED');
  }
 }],
 ['stale order revision cannot save a previous order',()=>{
  const s=confirmed(),queued=action(s,'SAVE_RECEIPT'),next=act(s,'PRESET',{value:'25'});
  blocked(next,reduce(next,queued),'STALE');
 }],
 ['stale step cannot save a newer status on behalf of older UI',()=>{
  const s=confirmed(),queued=action(s,'SAVE_RECEIPT'),next=act(s,'ADVANCE');
  blocked(next,reduce(next,queued),'STALE');
 }],
 ['stale draft is rejected even when its new representation means the same amount',()=>{
  const s=confirmed(),queued=action(s,'SAVE_RECEIPT'),next=act(s,'EDIT',{value:'100,00'});
  blocked(next,reduce(next,queued),'STALE');
 }],
 ['queued duplicate save cannot change the changed session and fresh duplicate is idempotent',()=>{
  const s=confirmed(),queued=action(s,'SAVE_RECEIPT'),first=reduce(s,queued);
  blocked(first,reduce(first,queued),'STALE');
  const again=act(first,'SAVE_RECEIPT');
  assert.equal(again.receiptSession.records.length,1);assert.equal(again.receiptOutcome,'UNCHANGED');
  assert.deepEqual(again.receiptSession.records,first.receiptSession.records);
 }],
 ['a new lifecycle status extends the existing receipt without duplicating it',()=>{
  const s=saved(),next=act(s,'ADVANCE'),t=act(next,'SAVE_RECEIPT');
  assert.equal(next.receiptOutcome,'');assert.equal(next.receiptSession,s.receiptSession);
  assert.equal(t.receiptOutcome,'UPDATED');assert.equal(t.receiptSession.records.length,1);
  const r=t.receiptSession.records[0],old=s.receiptSession.records[0];
  assert.equal(r.status,'SIMULATED_PAID');assert.equal(r.orderId,old.orderId);
  assert.equal(r.totalMinor,old.totalMinor);assert.equal(r.uniqueEvents,2);
  assert.deepEqual(r.orderSnapshot.events.slice(0,1),old.orderSnapshot.events);
 }],
 ['a new order preserves historical receipts and stale clear cannot erase a new receipt',()=>{
  const s=saved(),queued=action(s,'CLEAR_RECEIPTS');
  let next=act(s,'PRESET',{value:'25'});next=act(next,'ADVANCE');next=act(next,'SAVE_RECEIPT');
  assert.equal(next.receiptSession.records.length,2);blocked(next,reduce(next,queued),'STALE');
 }],
 ['stale remove cannot delete the updated receipt',()=>{
  const s=saved(),queued=action(s,'REMOVE_RECEIPT',{orderId:s.receiptSession.records[0].orderId});
  const next=act(act(s,'ADVANCE'),'SAVE_RECEIPT');blocked(next,reduce(next,queued),'STALE');
 }],
 ['fresh remove and clear remain local and a stale save cannot recreate a deleted receipt',()=>{
  const s=saved(),queued=action(s,'SAVE_RECEIPT');
  const next=act(s,'REMOVE_RECEIPT',{orderId:s.receiptSession.records[0].orderId});
  assert.equal(next.receiptOutcome,'REMOVED');assert.equal(next.receiptSession.records.length,0);
  blocked(next,reduce(next,queued),'STALE');
  const again=act(next,'SAVE_RECEIPT'),cleared=act(again,'CLEAR_RECEIPTS');
  assert.equal(cleared.receiptSession.records.length,0);assert.equal(cleared.receiptOutcome,'');
 }],
 ['language changes preserve receipt amounts and unsupported locale is rejected',()=>{
  const s=confirmed(),es=act(s,'SAVE_RECEIPT'),en=act(s,'SAVE_RECEIPT',{locale:'en'});
  assert.deepEqual(es.receiptSession.records,en.receiptSession.records);
  blocked(s,act(s,'SAVE_RECEIPT',{locale:'other'}),'REJECTED');
 }]
];
for(const [index,[name,run]] of cases.entries()){run();console.log('PASS '+String(index+1).padStart(2,'0')+': '+name);}
console.log('MWD_REM_RECEIPT_ATOMIC_SYNTHETIC_OK: '+cases.length+'/'+cases.length+' local DEMO cases');
