'use strict';
// Prepared differential tests: HTTP and per-request integration only.
// No listener, network, real token, user information or hosted write.
const {test}=require('node:test'),a=require('node:assert/strict');
const {createCustomerLabHttp,route}=require('./customer-lab-http.manual.cjs');
const origin='https://tfamyuqqpenilnovqjpp.supabase.co',gateway='https://sandbox.invalid';
const A='00000000-0000-4000-8000-000000000001',B='00000000-0000-4000-8000-000000000002';
const orderA='00000000-0000-4000-8000-000000000010',orderB='00000000-0000-4000-8000-000000000020';
const token=(sub,iss=origin+'/auth/v1')=>'e30.'+Buffer.from(JSON.stringify({iss,role:'authenticated',is_anonymous:false,sub})).toString('base64url')+'.synthetic';
const snapshot=n=>({kind:'immutable_wallet_snapshot',exportedAt:'2026-11-27T12:00:00.000Z',portfolio:{mode:'sandbox',assets:[{asset:'DIGITAL_TEST',availableMinor:n,reservedMinor:'0',totalMinor:n},{asset:'COIN_TEST',availableMinor:'0',reservedMinor:'0',totalMinor:'0'}],pendingRedemptionUsdMinor:'0',conversions:[]}});
const orderStatus=id=>({mode:'sandbox',orderId:id,status:'funding_pending',source:{currency:'USD',principalMinor:'100',feeMinor:'2',totalMinor:'102'},destination:{currency:'HNL',amountMinor:'2500'},acceptedAt:'2026-11-27T12:00:00.000Z'});
const reply=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{'content-type':'application/json'}});
function fixture({override,options={}}={}){
 const calls=[],revoked=new Set();
 const config={environment:'sandbox',publishableKey:'sb_publishable_synthetic_test_only',enrolledActors:[A,B],fetchImpl:async(url,init)=>{
  a.ok(url.startsWith(origin+'/rest/v1/rpc/'));
  a.equal(init.method,'POST');a.equal(init.redirect,'error');a.equal(init.credentials,'omit');a.equal(init.cache,'no-store');
  const actor=init.headers.authorization==='Bearer '+token(A)?A:init.headers.authorization==='Bearer '+token(B)?B:null;
  a.ok(actor);
  const rpc=url.split('/').at(-1);calls.push({rpc,actor});
  const special=override?.(rpc,actor,init);
  if(special!==undefined)return special;
  if(revoked.has(actor))return reply(null,403);
  if(rpc==='mwd_lab_session_identity'){a.equal(init.body,'{}');return reply({environment:'sandbox',actor});}
  if(rpc==='mwd_lab_read_wallet_snapshot'){a.equal(init.body,'{}');return reply(snapshot(actor===A?'100':'200'));}
  if(rpc==='mwd_lab_read_status'){const {p_order:id}=JSON.parse(init.body);return reply(id===(actor===A?orderA:orderB)?orderStatus(id):null);}
  a.fail('unexpected upstream route');
 },...options};
 return {handler:createCustomerLabHttp(config),calls,revoked,config};
}
function req(actor,action,options={}){
 const {url=gateway+route,method='POST',headers={},signal,raw,credential=token(actor)}=options;
 return new Request(url,{method,headers:{authorization:'Bearer '+credential,'content-type':'application/json',...headers},...(method==='GET'||method==='HEAD'?{}:{body:raw??JSON.stringify(action)}),signal});
}
async function check(response,status){
 a.equal(response.status,status);a.equal(response.headers.get('cache-control'),'no-store');
 a.equal(response.headers.get('x-content-type-options'),'nosniff');
 a.match(response.headers.get('content-type'),/^application\/json/);
 const body=await response.json();a.equal(body.ok,status===200);
 a.ok(!JSON.stringify(body).includes(token(A))&&!JSON.stringify(body).includes(token(B)));
 return body;
}
test('parallel wallet queries and navigation expose only the requesting enrolled account',async()=>{
 const {handler,calls}=fixture();
 const [ar,br,nr]=await Promise.all([handler(req(A,{service:'wallet'})),handler(req(B,{service:'digital_coin'})),handler(req(A,{service:'navigation'}))]);
 const [av,bv,nv]=await Promise.all([check(ar,200),check(br,200),check(nr,200)]);
 a.equal(av.value.assets[0].availableMinor,'100');a.equal(bv.value.assets[0].availableMinor,'200');
 a.equal(av.snapshot.kind,'immutable_wallet_snapshot');a.equal(nv.value.realPaymentsEnabled,false);
 a.equal(nv.value.services.find(s=>s.id==='history').state,'unavailable');a.ok(nv.value.services.every(s=>!s.canMoveFunds));
 a.equal(calls.filter(x=>x.rpc==='mwd_lab_session_identity').length,3);
});
test('own orders work; crossed order is not found; revocation blocks only that account',async()=>{
 const {handler,revoked}=fixture();
 a.equal((await check(await handler(req(A,{service:'remittances',orderId:orderA})),200)).value.orderId,orderA);
 a.equal((await check(await handler(req(B,{service:'remittances',orderId:orderA})),404)).code,'NOT_FOUND');
 revoked.add(A);
 const denied=await handler(req(A,{service:'wallet'}));a.equal(denied.headers.get('www-authenticate'),'Bearer');
 a.equal((await check(denied,401)).code,'AUTH_REQUIRED');
 a.equal((await check(await handler(req(B,{service:'remittances',orderId:orderB})),200)).value.orderId,orderB);
});
test('rejects writes, history, duplicate fields, extra identity and invalid order before upstream',async()=>{
 const {handler,calls}=fixture();
 for(const raw of ['{"service":"transfer"}','{"service":"history"}','{"service":"wallet","actor":"x"}','{"service":"wallet","service":"navigation"}','{"service":"remittances","orderId":"invalid"}','{"service":"wal let"}']){
  a.equal((await check(await handler(req(A,null,{raw})),400)).code,'INVALID_REQUEST');
 }
 await check(await handler(req(A,null,{raw:' '.repeat(257)})),413);
 await check(await handler(req(A,{service:'wallet'},{credential:token(A,'https://foreign.invalid/auth/v1')})),401);
 a.equal(calls.length,0);
});
test('requires HTTPS, exact path, POST, JSON and bearer; errors are not cached',async()=>{
 const {handler,calls}=fixture();
 for(const [opts,status] of [
  [{url:'http://sandbox.invalid'+route},400],
  [{url:gateway+route+'?actor=x'},400],
  [{url:gateway+'/wrong'},404],
  [{method:'GET'},405],
  [{headers:{'content-type':'text/plain'}},415],
  [{credential:'not-a-jwt'},401],
  [{headers:{'content-length':'257'}},413],
  [{headers:{'content-length':'1','transfer-encoding':'chunked'}},400]
 ])await check(await handler(req(A,{service:'wallet'},opts)),status);
 a.equal(calls.length,0);
});
test('fails closed on malformed private payload or upstream identity mismatch',async()=>{
 const bad=fixture({override:(rpc,actor)=>rpc==='mwd_lab_read_wallet_snapshot'?reply({...snapshot('100'),privateActor:actor}):undefined});
 await check(await bad.handler(req(A,{service:'wallet'})),503);
 const mismatch=fixture({override:rpc=>rpc==='mwd_lab_session_identity'?reply({environment:'sandbox',actor:B}):undefined});
 await check(await mismatch.handler(req(A,{service:'navigation'})),401);
 a.equal(mismatch.calls.length,1);
});
test('bounded concurrent requests, abort and late response cannot publish private data',async()=>{
 let finish,started;const ready=new Promise(resolve=>{started=resolve;});
 const {handler}=fixture({options:{maxActive:1},override:(rpc,actor,init)=>{
  if(rpc==='mwd_lab_read_wallet_snapshot'&&actor===A){started(init.signal);return new Promise(resolve=>{finish=resolve;});}
 }});
 const controller=new AbortController();
 const pending=handler(req(A,{service:'wallet'},{signal:controller.signal}));
 const upstreamSignal=await ready;
 await check(await handler(req(B,{service:'wallet'})),503);
 controller.abort();
 await check(await pending,408);a.equal(upstreamSignal.aborted,true);
 finish(reply(snapshot('100')));
});
test('production and implicit transports are rejected at construction',()=>{
 const {config}=fixture();
 a.throws(()=>createCustomerLabHttp({...config,environment:'production'}),/LAB_REQUEST_CONFIGURATION_REQUIRED/);
 a.throws(()=>createCustomerLabHttp({...config,fetchImpl:undefined}),/LAB_REQUEST_CONFIGURATION_REQUIRED/);
});
