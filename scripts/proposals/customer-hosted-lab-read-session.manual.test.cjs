'use strict';
// Prepared synthetic regression only. No network, passwords or real funds.
const {test}=require('node:test'),a=require('node:assert/strict');
const {createHostedLabReadSession:create}=require('./customer-hosted-lab-read-session.manual.cjs');
const origin='https://tfamyuqqpenilnovqjpp.supabase.co';
const alice='00000000-0000-4000-8000-000000000001',bob='00000000-0000-4000-8000-000000000002';
const order='00000000-0000-4000-8000-000000000010';
const token=sub=>'e30.'+Buffer.from(JSON.stringify({iss:origin+'/auth/v1',role:'authenticated',is_anonymous:false,sub})).toString('base64url')+'.test';
const snapshot=n=>({kind:'immutable_wallet_snapshot',exportedAt:'2026-11-27T12:00:00.000Z',portfolio:{mode:'sandbox',assets:[{asset:'DIGITAL_TEST',availableMinor:n,reservedMinor:'0',totalMinor:n},{asset:'COIN_TEST',availableMinor:'0',reservedMinor:'0',totalMinor:'0'}],pendingRedemptionUsdMinor:'0',conversions:[]}});
const status={mode:'sandbox',orderId:order,status:'funding_pending',source:{currency:'USD',principalMinor:'100',feeMinor:'2',totalMinor:'102'},destination:{currency:'HNL',amountMinor:'2500'},acceptedAt:'2026-11-27T12:00:00.000Z'};
const reply=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{'content-type':'application/json'}});
function fixture(read){
 const calls=[];
 const host=create({environment:'sandbox',publishableKey:'sb_publishable_synthetic_test_only',enrolledActors:[alice,bob],fetchImpl:(url,init)=>{
  a.ok(url.startsWith(origin+'/rest/v1/rpc/'));
  a.equal(init.redirect,'error');a.equal(init.credentials,'omit');
  const actor=init.headers.authorization==='Bearer '+token(alice)?alice:init.headers.authorization==='Bearer '+token(bob)?bob:null;
  a.ok(actor);
  const rpc=url.split('/').at(-1);calls.push({rpc,actor,body:init.body});
  if(rpc==='mwd_lab_session_identity')return Promise.resolve(reply({environment:'sandbox',actor}));
  return read(rpc,actor,init);
 }});
 return {host,calls};
}
test('read receipts bind to session, service and exact result; no history or writes',async()=>{
 const {host,calls}=fixture(async(rpc,actor)=>reply(rpc==='mwd_lab_read_status'?status:snapshot(actor===alice?'100':'200')));
 const av=await host.replaceSession(token(alice));const aw=await host.readWallet(av);
 a.equal(aw.ok,true);a.equal(host.isCurrentResult(av,'wallet',aw),true);
 a.equal(host.isCurrentResult(av,'digital_coin',aw),false);a.equal(host.isCurrentResult(av,'wallet',{...aw}),false);
 const ar=await host.readRemittance(av,order);a.equal(ar.ok,true);a.equal(host.isCurrentResult(av,'remittances',ar),true);
 a.deepEqual(JSON.parse(calls.at(-1).body),{p_order:order});
 const bv=await host.replaceSession(token(bob));
 a.equal(host.isCurrentResult(av,'wallet',aw),false);a.equal(host.isCurrentResult(bv,'remittances',ar),false);
 const count=calls.length;a.equal((await host.readWallet(av)).code,'AUTH_REQUIRED');a.equal(calls.length,count);
 const bw=await host.readDigitalCoin(bv);a.equal(bw.value.assets[0].availableMinor,'200');a.equal(host.isCurrentResult(bv,'digital_coin',bw),true);
 host.signOut();a.equal(host.isCurrentResult(bv,'digital_coin',bw),false);
});
test('account change cancels pending old reads and discards a late authorization denial',async()=>{
 let finish,signal;const {host}=fixture((rpc,actor,init)=>{
  if(actor===alice){signal=init.signal;return new Promise(resolve=>{finish=resolve;});}
  return Promise.resolve(reply(snapshot('200')));
 });
 const av=await host.replaceSession(token(alice));const pending=host.readWallet(av);
 const bv=await host.replaceSession(token(bob));a.equal(signal.aborted,true);
 a.deepEqual(await pending,{ok:false,code:'AUTH_REQUIRED'});
 finish(reply(null,403));const bw=await host.readWallet(bv);
 a.equal(bw.ok,true);a.equal(host.current(),bv);a.equal(host.isCurrentResult(bv,'wallet',bw),true);
});
test('current authorization denial invalidates all readers; missing order is distinct',async()=>{
 let denied=false;const {host,calls}=fixture(async rpc=>rpc==='mwd_lab_read_status'?reply(null):denied?reply(null,403):reply(snapshot('100')));
 const v=await host.replaceSession(token(alice));const old=await host.readWallet(v);
 a.equal((await host.readRemittance(v,order)).code,'NOT_FOUND');a.equal(host.current(),v);
 denied=true;a.equal((await host.readDigitalCoin(v)).code,'AUTH_REQUIRED');
 a.equal(host.current().sessionState,'locked');a.equal(host.isCurrentResult(v,'wallet',old),false);
 const count=calls.length;a.equal((await host.readRemittance(v,order)).code,'AUTH_REQUIRED');a.equal(calls.length,count);
 host.dispose();
});
