'use strict';
// Manual isolated fixture checks only. Not called by an active workflow.
// Requires separately approved execution; no network, accounts or real funds.
if(process.argv.length!==3||process.argv[2]!=='MWD_REM_ADVANCE_ATOMIC_SYNTHETIC_AUTHORIZED')
 throw Error('Explicit isolated check authorization required');
const assert=require('node:assert/strict');
const {createRemittanceInteraction:create,reduceRemittanceInteraction:reduce,SCENARIOS}=require('./mwd-remittance-interaction-state.manual.cjs');
function action(s,kind,extra={}){return {kind,expectedRevision:s.revision,expectedStep:s.step,expectedDraftRevision:s.draftRevision,...extra};}
function apply(s,kind,extra){return reduce(s,action(s,kind,extra));}
const cases=[
 ['initial state is immutable and starts with untouched fictional USD 100',()=>{
  const s=create();assert.deepEqual(s,{amount:'100.00',draft:'100.00',revision:0,draftRevision:0,step:0,scenario:'delivery'});assert(Object.isFrozen(s));
 }],
 ['unapplied and invalid amounts cannot advance',()=>{
  const s=apply(create(),'EDIT',{value:'10.25'});assert.equal(reduce(s,action(s,'ADVANCE')),s);
  const invalid=apply(s,'EDIT',{value:'0'});assert.equal(apply(invalid,'ADVANCE'),invalid);
 }],
 ['apply amount atomically resets step and advances order identity',()=>{
  let s=apply(create(),'ADVANCE');s=apply(s,'EDIT',{value:'50,25'});
  const t=apply(s,'CALCULATE',{expectedDraft:'50,25'});assert.deepEqual(t,{amount:'50.25',draft:'50.25',revision:1,draftRevision:0,step:0,scenario:'delivery'});assert(Object.isFrozen(t));
 }],
 ['stale progression after changing preset is rejected',()=>{
  const original=create(),queued=action(original,'ADVANCE');
  const changed=apply(original,'PRESET',{value:'25'});
  assert.equal(changed.revision,1);assert.equal(reduce(changed,queued),changed);
 }],
 ['duplicate tap from same displayed step cannot skip confirmation',()=>{
  const original=create(),queued=action(original,'ADVANCE'),one=reduce(original,queued);
  assert.equal(one.step,1);assert.equal(reduce(one,queued),one);assert.equal(apply(one,'ADVANCE').step,2);
 }],
 ['obsolete calculate action cannot apply a later edited amount',()=>{
  let s=apply(create(),'EDIT',{value:'25.25'});const queued=action(s,'CALCULATE',{expectedDraft:s.draft});
  s=apply(s,'EDIT',{value:'40.00'});assert.equal(reduce(s,queued),s);assert.equal(apply(s,'CALCULATE',{expectedDraft:s.draft}).amount,'40.00');
 }],
 ['restore preserves original order identity and obsolete restore is ignored',()=>{
  let s=apply(create(),'EDIT',{value:'1'});const stale=action(s,'RESTORE',{expectedDraft:s.draft});
  s=apply(s,'EDIT',{value:'2'});assert.equal(reduce(s,stale),s);
  const t=apply(s,'RESTORE',{expectedDraft:s.draft});assert.equal(t.draft,'100.00');assert.equal(t.revision,0);assert.equal(t.step,0);
 }],
 ['scenario change rejects pending quote and invalidates older progression',()=>{
  const original=create(),queued=action(original,'ADVANCE'),pending=apply(original,'EDIT',{value:'10'});
  assert.equal(apply(pending,'SELECT',{value:'cancel'}),pending);
  const changed=apply(original,'SELECT',{value:'cancel'});assert.equal(changed.scenario,'cancel');assert.equal(changed.revision,1);assert.equal(reduce(changed,queued),changed);
 }],
 ['terminal scenario does not progress past its modeled states',()=>{
  let s=apply(create(),'SELECT',{value:'expiry'});s=apply(s,'ADVANCE');
  assert.equal(s.step,SCENARIOS.expiry.length);assert.equal(apply(s,'ADVANCE'),s);
 }],
 ['reset clears pending amount and invalidates prior actions without changing scenario',()=>{
  let s=apply(create(),'SELECT',{value:'cancelAfterConfirm'});s=apply(s,'ADVANCE');
  const queued=action(s,'ADVANCE');s=apply(s,'EDIT',{value:'350'});
  const t=apply(s,'RESET');assert.equal(t.amount,'100.00');assert.equal(t.draft,'100.00');assert.equal(t.scenario,'cancelAfterConfirm');assert.equal(t.step,0);assert.equal(t.revision,2);assert.equal(reduce(t,queued),t);
 }],
 ['unrecognized preset and scenario are ignored',()=>{
  const s=create();assert.equal(apply(s,'PRESET',{value:'999'}),s);assert.equal(apply(s,'SELECT',{value:'toString'}),s);
 }],
 ['new order stops at the maximum supported revision',()=>{
  const s=Object.freeze({...create(),revision:0xffffffffffff});
  assert.equal(apply(s,'PRESET',{value:'25'}),s);assert.equal(apply(s,'RESET'),s);
 }]
];
for(const [index,[name,run]] of cases.entries()){run();console.log('PASS '+String(index+1).padStart(2,'0')+': '+name);}
console.log('MWD_REM_ADVANCE_ATOMIC_SYNTHETIC_OK: '+cases.length+'/'+cases.length+' local DEMO cases');
