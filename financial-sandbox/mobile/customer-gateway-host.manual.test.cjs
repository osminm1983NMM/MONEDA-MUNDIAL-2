'use strict';
// Differential mobile host tests; synthetic Fetch responses only.
// Not executed automatically; no Android build, real identities or network.
const {test}=require('node:test'),a=require('node:assert/strict');
const {createCustomerGatewayHost}=require('./customer-gateway-host.cjs');
const {projectCustomerNavigation}=require('../../scripts/proposals/customer-navigation-contract.manual.cjs');
const gateway='https://sandbox.invalid',issuer='https://tfamyuqqpenilnovqjpp.supabase.co/auth/v1';
const A='00000000-0000-4000-8000-000000000001',B='00000000-0000-4000-8000-000000000002';
const idA='00000000-0000-4000-8000-000000000010',idB='00000000-0000-4000-8000-000000000020';
const token=sub=>'e30.'+Buffer.from(JSON.stringify({iss:issuer,role:'authenticated',is_anonymous:false,sub})).toString('base64url')+'.synthetic';
const snapshot={kind:'immutable_wallet_snapshot',exportedAt:'2026-11-27T12:00:00.000Z'};
const portfolio=n=>({mode:'sandbox',assets:[{asset:'DIGITAL_TEST',availableMinor:n,reservedMinor:'0',totalMinor:n},{asset:'COIN_TEST',availableMinor:'0',reservedMinor:'0',totalMinor:'0'}],pendingRedemptionUsdMinor:'0',conversions:[]});
const order=id=>({mode:'sandbox',orderId:id,status:'funding_pending',source:{currency:'USD',principalMinor:'100',feeMinor:'2',totalMinor:'102'},destination:{currency:'HNL',amountMinor:'2500'},acceptedAt:snapshot.exportedAt});
const navigation=locale=>projectCustomerNavigation({environment:'sandbox',locale,sessionState:'verified',services:{wallet:'read_only',history:'unavailable',remittances:'read_only',digital_coin:'read_only'}});
const json=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json','cache-control':'no-store',...headers}});
const wallet=n=>json({ok:true,value:portfolio(n),snapshot});
const denied=()=>json({ok:false,code:'AUTH_REQUIRED'},401,{'www-authenticate':'Bearer'});
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
function fixture({intercept,locale='es',onChange}={}){
 const events=[],calls=[];let losses=0;
 const host=createCustomerGatewayHost({environment:'sandbox',approvedGatewayOrigin:gateway,locale,onChange:v=>{events.push(v);onChange?.(v);},onSessionLoss:()=>{losses++;},fetchImpl:async(url,init)=>{
  a.equal(url,gateway+'/v1/sandbox/customer/read');
  const actor=init.headers.authorization==='Bearer '+token(A)?A:init.headers.authorization==='Bearer '+token(B)?B:null;
  a.ok(actor);const action=JSON.parse(init.body);calls.push({actor,action,signal:init.signal});
  const custom=intercept?.(actor,action,init.signal);
  if(custom!==undefined)return custom;
  if(action.service==='navigation')return json({ok:true,value:navigation(locale)});
  if(action.service==='remittances')return action.orderId===(actor===A?idA:idB)?json({ok:true,value:order(action.orderId)}):json({ok:false,code:'NOT_FOUND'},404);
  return wallet(actor===A?'100':'200');
 }});
 return {host,events,calls,losses:()=>losses};
}
function empty(v){a.ok(Object.values(v.views).every(x=>x.state==='idle'&&Object.keys(x).length===1));}
test('verified mobile navigation exposes only read-only services; exact dated snapshot is immutable',async()=>{
 const {host,calls}=fixture({locale:'en'});
 const signed=await host.replaceSession(token(A));
 a.equal(signed.navigation.locale,'en');a.equal(signed.navigation.realPaymentsEnabled,false);
 a.equal(signed.navigation.services.find(s=>s.id==='history').state,'unavailable');
 await host.refresh(signed,'history');a.equal(calls.length,1);
 const next=await host.refresh(signed,'wallet');
 a.equal(next.views.wallet.value.assets[0].availableMinor,'100');a.deepEqual(next.views.wallet.snapshot,snapshot);
 a.ok(Object.isFrozen(next.views.wallet.value.assets[0]));
 a.ok(!JSON.stringify(next).includes(token(A)));
 a.equal(host.isCurrent(signed),false);a.equal(host.isCurrent(next),true);
 host.dispose();
});
test('session replacement clears all private state synchronously and stale actions are ignored',async()=>{
 const {host,calls}=fixture();
 await host.replaceSession(token(A));await host.refresh(host.current(),'wallet');await host.refresh(host.current(),'remittances',idA);
 const stale=host.current();const replacing=host.replaceSession(token(B));
 empty(host.current());a.equal(host.current().navigation.sessionState,'verifying');
 await replacing;const count=calls.length;
 await host.refresh(stale,'wallet');await host.clearRemittance(stale);a.equal(calls.length,count);
 await host.refresh(host.current(),'wallet');
 a.equal(host.current().views.wallet.value.assets[0].availableMinor,'200');
 a.equal(host.current().views.remittances.state,'idle');host.dispose();
});
test('late denial from A cannot lock a replacement B session',async()=>{
 const pending=deferred(),started=deferred();
 const {host,losses}=fixture({intercept:(actor,action,signal)=>{
  if(actor===A&&action.service==='wallet'){started.resolve(signal);return pending.promise;}
 }});
 await host.replaceSession(token(A));const old=host.refresh(host.current(),'wallet');const signal=await started.promise;
 await host.replaceSession(token(B));a.equal(signal.aborted,true);
 await old;pending.resolve(denied());
 await host.refresh(host.current(),'wallet');
 a.equal(host.current().views.wallet.value.assets[0].availableMinor,'200');a.equal(losses(),0);
 host.dispose();
});
test('current authorization denial clears every view and invokes session loss once',async()=>{
 let revoke=false;const {host,losses}=fixture({intercept:(actor,action)=>revoke&&action.service==='digital_coin'?denied():undefined});
 await host.replaceSession(token(A));await host.refresh(host.current(),'wallet');await host.refresh(host.current(),'remittances',idA);
 revoke=true;await host.refresh(host.current(),'digital_coin');
 a.equal(host.current().navigation.sessionState,'locked');empty(host.current());a.equal(losses(),1);
 await host.refresh(host.current(),'wallet');a.equal(losses(),1);host.dispose();
});
test('changing remittance selection clears old result and cancels an obsolete request',async()=>{
 const pending=deferred(),started=deferred();let delayed=true;
 const {host}=fixture({intercept:(actor,action,signal)=>{
  if(action.service==='remittances'&&delayed){started.resolve(signal);return pending.promise;}
 }});
 await host.replaceSession(token(A));const old=host.refresh(host.current(),'remittances',idA);const signal=await started.promise;
 host.clearRemittance(host.current());a.equal(signal.aborted,true);a.equal(host.current().views.remittances.state,'idle');
 delayed=false;await host.refresh(host.current(),'remittances',idB);
 pending.resolve(json({ok:true,value:order(idA)}));await old;
 a.deepEqual(host.current().views.remittances,{state:'error',code:'NOT_FOUND'});
 a.equal(host.current().navigation.sessionState,'verified');host.dispose();
});
test('logout during verification and disposal prevent late publication',async()=>{
 const pending=deferred(),started=deferred();
 const {host,calls}=fixture({intercept:(actor,action,signal)=>{started.resolve(signal);return pending.promise;}});
 const login=host.replaceSession(token(A));const signal=await started.promise;
 host.signOut();a.equal(signal.aborted,true);empty(host.current());await login;
 pending.resolve(json({ok:true,value:navigation('es')}));
 host.dispose();await host.replaceSession(token(B));
 a.equal(calls.length,1);a.equal(host.current().navigation.sessionState,'signed_out');
 a.equal(host.isCurrent(host.current()),false);
});
