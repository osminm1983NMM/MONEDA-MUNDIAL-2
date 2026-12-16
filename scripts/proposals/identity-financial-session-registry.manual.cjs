'use strict';
const assert=require('node:assert/strict');
const {createSyntheticSessionRegistry}=require('./identity-financial-session-registry.draft.cjs');
const {createSyntheticTrustContext}=require('./identity-trust-context.draft.cjs');
let now=1000;
const clock=()=>now;
const reg=createSyntheticSessionRegistry({environment:'synthetic',clock,maxSessions:2,maxTtlMs:2000});
const trust=createSyntheticTrustContext({authority:reg.authority,clock,policy:{
 maxAuthAgeMs:2000,maxContextAgeMs:100,services:{
 lab:{issuer:'fixture:lab-issuer',audience:'fixture:lab-audience'},
 demo:{issuer:'fixture:demo-issuer',audience:'fixture:demo-audience'}}}});
const issue=(subject,service='lab',ttlMs=1000)=>reg.issue({subject,service,ttlMs});
function run(){
 try{
  assert.throws(()=>createSyntheticSessionRegistry({environment:'production',clock}));
  assert.throws(()=>issue('real-user'));assert.throws(()=>issue('fixture:a','lab',2001));
  assert.equal(reg.resolveFixtureToken('fixture-A'),null);
  console.log('OK 01 synthetic-only issuance and bounded lifetime');
  const a=issue('fixture:a'),b=issue('fixture:b','demo');
  assert.match(a.token,/^fixture-[a-f0-9]{64}$/);assert.notEqual(a.token,b.token);
  assert.notEqual(a.sessionId,b.sessionId);assert.equal(Object.keys(a).length,3);
  const handle=reg.resolveFixtureToken(a.token);
  assert.ok(handle);assert.equal(reg.resolveFixtureToken(a.token),handle);
  assert.equal(reg.resolveFixtureToken('fixture-'+'0'.repeat(64)),null);
  console.log('OK 02 random bearer and opaque handle resolution');
  const ctx=trust.verifyFixture(handle,'lab','read_resource');
  assert.ok(ctx);assert.equal(trust.inspectCurrent(ctx,'lab','read_resource').subject,'fixture:a');
  assert.equal(trust.verifyFixture(handle,'demo','read_resource'),null);
  assert.equal(trust.verifyFixture({},'lab','read_resource'),null);
  assert.equal(trust.inspectCurrent(ctx,'lab','confirm_link'),null);
  console.log('OK 03 service and purpose isolation through actual trust context');
  assert.throws(()=>issue('fixture:c'));
  assert.equal(reg.revoke(a.sessionId),true);assert.equal(reg.resolveFixtureToken(a.token),null);
  assert.equal(trust.inspectCurrent(ctx,'lab','read_resource'),null);
  assert.equal(reg.revoke(a.sessionId),false);
  const c=issue('fixture:c','lab',500);assert.notEqual(c.token,a.token);
  console.log('OK 04 capacity and immediate revocation');
  now=1500;assert.equal(reg.resolveFixtureToken(c.token),null);
  assert.ok(reg.resolveFixtureToken(b.token));
  now=2000;assert.equal(reg.resolveFixtureToken(b.token),null);
  const d=issue('fixture:d');assert.ok(reg.resolveFixtureToken(d.token));
  console.log('OK 05 expiry releases capacity and old tokens remain invalid');
  now=1999;assert.equal(reg.resolveFixtureToken(d.token),null);assert.throws(()=>issue('fixture:e'));
  reg.close();assert.equal(reg.resolveFixtureToken(d.token),null);assert.throws(()=>issue('fixture:e'));
  console.log('OK 06 clock rollback rejected and registry shutdown invalidates all');
  console.log('Completed 6 synthetic session registry checks; no production authentication.');
 }finally{reg.close();}
}
if(require.main===module)run();
