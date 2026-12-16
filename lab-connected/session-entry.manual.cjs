'use strict';
// Manual offline regression only; no credentials, network or deployment.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createEntryGate}=require('./session-entry.cjs');
const fixture='fixture-'+'a'.repeat(64);
function setup(){
  let active=true,now=1000;
  const gate=createEntryGate({isActive:()=>active,clock:()=>now});
  return {gate,active:v=>{active=v;},clock:v=>{now=v;}};
}
test('valid fixture opens once synchronously and cannot be overwritten',()=>{
  const {gate}=setup(),e=gate.epoch();
  assert.equal(gate.edit(fixture,e),true);
  const session=gate.open(e);
  assert.deepEqual(session,{token:fixture,expiresAtMs:61000});
  assert.equal(Object.isFrozen(session),true);
  assert.equal(gate.open(e),null);
  assert.equal(gate.edit(fixture,e),false);
});
test('old input and button events cannot reopen a closed form',()=>{
  const {gate}=setup(),old=gate.epoch();
  gate.edit(fixture,old);
  const fresh=gate.reset();
  assert.notEqual(old,fresh);
  assert.equal(gate.edit(fixture,old),false);
  assert.equal(gate.open(old),null);
  assert.equal(gate.open(fresh),null);
  assert.equal(gate.edit(fixture,fresh),true);
  assert.equal(gate.open(fresh).token,fixture);
});
test('background clears draft and rejects delayed callbacks after foreground',()=>{
  const {gate,active}=setup(),old=gate.epoch();
  gate.edit(fixture,old);active(false);
  assert.equal(gate.open(old),null);
  assert.equal(gate.edit(fixture,old),false);
  const fresh=gate.reset();active(true);
  assert.equal(gate.edit(fixture,old),false);
  assert.equal(gate.open(fresh),null);
});
test('reject malformed tokens, oversized input and unsafe clock',()=>{
  const {gate,clock}=setup(),e=gate.epoch();
  assert.equal(gate.edit('real-credential',e),true);
  assert.equal(gate.open(e),null);
  assert.equal(gate.edit('x'.repeat(73),e),false);
  gate.edit(fixture,e);clock(Number.MAX_SAFE_INTEGER);
  assert.equal(gate.open(e),null);
});
