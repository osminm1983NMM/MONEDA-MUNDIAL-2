'use strict';
// Prepared only. All responses are synthetic; no network or real credentials.
const {test}=require('node:test'),a=require('node:assert/strict');
const {createHostedLabNavigation:create}=require('./customer-hosted-lab-navigation.manual.cjs');
const origin='https://tfamyuqqpenilnovqjpp.supabase.co';
const alice='00000000-0000-4000-8000-000000000001',bob='00000000-0000-4000-8000-000000000002';
const key='sb_publishable_synthetic_test_only';
const token=(sub=alice,extra={})=>'e30.'+Buffer.from(JSON.stringify({iss:origin+'/auth/v1',role:'authenticated',is_anonymous:false,sub,...extra})).toString('base64url')+'.test';
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json'}});
const fixture=fetchImpl=>create({environment:'sandbox',publishableKey:key,enrolledActors:[alice],fetchImpl});
test('server-confirmed enrolled identity opens only sandbox readers',async()=>{
 const t=token();let calls=0;const host=fixture(async(url,init)=>{
  calls++;a.equal(url,origin+'/rest/v1/rpc/mwd_lab_session_identity');a.equal(init.headers.authorization,'Bearer '+t);
  a.equal(init.method,'POST');a.equal(init.redirect,'error');a.equal(init.credentials,'omit');a.equal(init.body,'{}');
  return reply({environment:'sandbox',actor:alice});
 });
 const view=await host.replaceSession(t);
 a.equal(calls,1);a.equal(view.sessionState,'verified');a.equal(view.realPaymentsEnabled,false);
 for(const id of ['wallet','remittances','digital_coin'])a.equal(host.canOpenReadOnlyView(view,id),true);
 a.equal(host.canOpenReadOnlyView(view,'history'),false);
 a.ok(view.services.every(s=>s.canMoveFunds===false));
 a.ok(!JSON.stringify(view).includes(alice)&&!JSON.stringify(view).includes(t));
});
test('wrong issuer, unknown actor and anonymous tokens never call remote verifier',async()=>{
 let calls=0;const host=fixture(async()=>{calls++;return reply(null);});
 for(const t of [token(bob),token(alice,{iss:'https://other.invalid/auth/v1'}),token(alice,{is_anonymous:true})]){
  const view=await host.replaceSession(t);a.equal(view.sessionState,'locked');a.equal(view.services.length,0);
 }
 a.equal(calls,0);
});
test('revocation, identity mismatch and remote failure keep all navigation closed',async()=>{
 for(const response of [()=>reply(null),()=>reply(null,401),()=>reply(null,403),()=>reply({environment:'sandbox',actor:bob}),()=>reply(null,500)]){
  const host=fixture(async()=>response());const view=await host.replaceSession(token());
  a.equal(view.sessionState,'locked');a.equal(view.services.length,0);a.equal(view.realPaymentsEnabled,false);
 }
});
test('logout rejects a delayed server response and obsolete navigation press',async()=>{
 let finish,requestSignal;const host=fixture((url,init)=>{requestSignal=init.signal;return new Promise(resolve=>{finish=resolve;});});
 const pending=host.replaceSession(token());const obsolete=host.current();
 host.signOut();a.equal(requestSignal.aborted,true);await pending;
 finish(reply({environment:'sandbox',actor:alice}));
 a.equal(host.current().sessionState,'signed_out');a.equal(host.canOpenReadOnlyView(obsolete,'wallet'),false);
});
test('production configuration and implicit networking are refused',()=>{
 const args={environment:'sandbox',publishableKey:key,enrolledActors:[alice],fetchImpl:async()=>reply(null)};
 a.throws(()=>create({...args,environment:'production'}),/LAB_NAVIGATION_CONFIGURATION_REQUIRED/);
 a.throws(()=>create({...args,fetchImpl:undefined}),/LAB_NAVIGATION_CONFIGURATION_REQUIRED/);
});
