'use strict';
// Differential integration only. All Fetch calls are in-memory; no server or live accounts.
const {test}=require('node:test'),a=require('node:assert/strict');
const {createCustomerLabClient}=require('./customer-lab-client.manual.cjs');
const {createCustomerLabHttp,route}=require('./customer-lab-http.manual.cjs');
const origin='https://tfamyuqqpenilnovqjpp.supabase.co',gateway='https://sandbox.invalid';
const A='00000000-0000-4000-8000-000000000001',B='00000000-0000-4000-8000-000000000002';
const idA='00000000-0000-4000-8000-000000000010',idB='00000000-0000-4000-8000-000000000020';
const token=(sub,extra={})=>'e30.'+Buffer.from(JSON.stringify({iss:origin+'/auth/v1',role:'authenticated',is_anonymous:false,sub,...extra})).toString('base64url')+'.synthetic';
const snapshot=n=>({kind:'immutable_wallet_snapshot',exportedAt:'2026-11-27T12:00:00.000Z',portfolio:{mode:'sandbox',assets:[{asset:'DIGITAL_TEST',availableMinor:n,reservedMinor:'0',totalMinor:n},{asset:'COIN_TEST',availableMinor:'0',reservedMinor:'0',totalMinor:'0'}],pendingRedemptionUsdMinor:'0',conversions:[]}});
const status=id=>({mode:'sandbox',orderId:id,status:'funding_pending',source:{currency:'USD',principalMinor:'100',feeMinor:'2',totalMinor:'102'},destination:{currency:'HNL',amountMinor:'2500'},acceptedAt:'2026-11-27T12:00:00.000Z'});
const json=(value,status=200,headers={})=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json','cache-control':'no-store',...headers}});
const client=(fetchImpl,extra={})=>createCustomerLabClient({environment:'sandbox',approvedGatewayOrigin:gateway,fetchImpl,...extra});
function fixture(locale='es'){
 const revoked=new Set(),calls=[];
 const handler=createCustomerLabHttp({environment:'sandbox',locale,publishableKey:'sb_publishable_synthetic_test_only',enrolledActors:[A,B],fetchImpl:async(url,init)=>{
  const sub=init.headers.authorization==='Bearer '+token(A)?A:init.headers.authorization==='Bearer '+token(B)?B:null;
  a.ok(sub);a.ok(url.startsWith(origin+'/rest/v1/rpc/'));
  const rpc=url.split('/').at(-1);
  if(revoked.has(sub))return json(null,403);
  if(rpc==='mwd_lab_session_identity')return json({environment:'sandbox',actor:sub});
  if(rpc==='mwd_lab_read_wallet_snapshot')return json(snapshot(sub===A?'100':'200'));
  if(rpc==='mwd_lab_read_status'){const id=JSON.parse(init.body).p_order;return json(id===(sub===A?idA:idB)?status(id):null);}
  a.fail('unexpected upstream request');
 }});
 return {revoked,calls,handler,client:client((url,init)=>{
  a.equal(url,gateway+route);a.equal(init.method,'POST');a.equal(init.redirect,'error');a.equal(init.credentials,'omit');a.equal(init.cache,'no-store');
  calls.push(JSON.parse(init.body));return handler(new Request(url,init));
 },{locale})};
}
test('client and gateway round trip all supported services and both locales',async()=>{
 for(const locale of ['es','en']){
  const {client:c}=fixture(locale);
  const [n,w,d,r]=await Promise.all([c.navigation(token(A)),c.wallet(token(A)),c.digitalCoin(token(B)),c.remittance(token(B),idB)]);
  a.equal(n.ok,true);a.equal(n.value.locale,locale);a.equal(n.value.realPaymentsEnabled,false);
  a.equal(w.value.assets[0].availableMinor,'100');a.equal(d.value.assets[0].availableMinor,'200');
  a.equal(w.snapshot.kind,'immutable_wallet_snapshot');a.equal(r.value.orderId,idB);
 }
});
test('crossed order and revoked account fail without invalidating the other account',async()=>{
 const {client:c,revoked}=fixture();
 a.deepEqual(await c.remittance(token(B),idA),{ok:false,code:'NOT_FOUND'});
 revoked.add(A);
 a.deepEqual(await c.wallet(token(A)),{ok:false,code:'AUTH_REQUIRED'});
 a.equal((await c.wallet(token(B))).value.assets[0].availableMinor,'200');
});
test('missing gateway route and malformed errors do not masquerade as missing remittances',async()=>{
 for(const [value,statusCode,headers] of [
  [{ok:false,code:'ROUTE_NOT_FOUND'},404,{}],
  [{error:'not found'},404,{}],
  [{ok:false,code:'AUTH_REQUIRED'},401,{}],
  [{ok:false,code:'AUTH_REQUIRED',extra:true},401,{'www-authenticate':'Bearer'}]
 ])a.deepEqual(await client(async()=>json(value,statusCode,headers)).remittance(token(A),idA),{ok:false,code:'UNAVAILABLE'});
 const {handler}=fixture();
 const response=await handler(new Request(gateway+'/wrong',{method:'POST',headers:{authorization:'Bearer '+token(A),'content-type':'application/json'},body:JSON.stringify({service:'remittances',orderId:idA})}));
 a.equal(response.status,404);a.deepEqual(await response.json(),{ok:false,code:'ROUTE_NOT_FOUND'});
});
test('foreign issuer, anonymous token and invalid order never leave the client',async()=>{
 let calls=0;const c=client(async()=>{calls++;return json(null);});
 a.deepEqual(await c.wallet(token(A,{iss:'https://foreign.invalid/auth/v1'})),{ok:false,code:'AUTH_REQUIRED'});
 a.deepEqual(await c.navigation(token(A,{is_anonymous:true})),{ok:false,code:'AUTH_REQUIRED'});
 a.deepEqual(await c.remittance(token(A),'invalid'),{ok:false,code:'INVALID_REQUEST'});a.equal(calls,0);
});
test('rejects cached or altered responses and permission escalation',async()=>{
 const {client:good}=fixture();
 const n=await good.navigation(token(A));
 for(const response of [
  ()=>json(n,200,{'cache-control':'public'}),
  ()=>json({...n,value:{...n.value,realPaymentsEnabled:true}}),
  ()=>json({...n,actor:A}),
  ()=>new Response('{"ok":true,"ok":false}',{headers:{'content-type':'application/json','cache-control':'no-store'}})
 ])a.deepEqual(await client(async()=>response()).navigation(token(A)),{ok:false,code:'UNAVAILABLE'});
});
test('abort cancels transport and prevents publication of late payload',async()=>{
 let finish,started;const ready=new Promise(resolve=>{started=resolve;});
 const c=client((url,init)=>{started(init.signal);return new Promise(resolve=>{finish=resolve;});},{maxActive:1});
 const controller=new AbortController();
 const pending=c.wallet(token(A),controller.signal),upstream=await ready;
 controller.abort();a.deepEqual(await pending,{ok:false,code:'UNAVAILABLE'});a.equal(upstream.aborted,true);
 a.deepEqual(await c.wallet(token(B)),{ok:false,code:'UNAVAILABLE'});
 finish(json({ok:true,value:snapshot('100').portfolio,snapshot:{kind:'immutable_wallet_snapshot',exportedAt:'2026-11-27T12:00:00.000Z'}}));
});

test('rejects alternate Supabase and noncanonical gateway origins before transport',()=>{
 let calls=0;const fetchImpl=async()=>{calls++;throw Error('UNEXPECTED_NETWORK');};
 for(const approvedGatewayOrigin of [origin,'https://another.supabase.co','https://another.supabase.com','https://supabase.co','https://supabase.com','https://sandbox.invalid:8443','https://sandbox.invalid/','https://sandbox.invalid.','https://127.0.0.1','https://[::1]','https://user@sandbox.invalid']){
  a.throws(()=>client(fetchImpl,{approvedGatewayOrigin}),/INVALID_GATEWAY_ORIGIN/);
 }
 a.equal(calls,0);
});

test('verified navigation supports opposite display locale without altering permissions',async()=>{
 for(const serverLocale of ['es','en']){
  const {handler}=fixture(serverLocale);
  const locale=serverLocale==='es'?'en':'es';
  const c=client((url,init)=>handler(new Request(url,init)),{locale});
  const result=await c.navigation(token(A));
  a.equal(result.ok,true);a.equal(result.value.locale,locale);
  a.equal(result.value.realPaymentsEnabled,false);
  a.deepEqual(result.value.services.map(s=>[s.id,s.state,s.canOpenReadOnlyView,s.canMoveFunds]),[
   ['wallet','read_only',true,false],['history','unavailable',false,false],['remittances','read_only',true,false],['digital_coin','read_only',true,false]
  ]);
  a.equal(result.value.services[0].label,locale==='es'?'Billetera':'Wallet');
  a.equal((await c.wallet(token(A))).ok,true);
 }
});
test('opposite locale does not permit malformed labels or altered authorization',async()=>{
 const {client:good}=fixture('en');const n=await good.navigation(token(A));
 const altered=[{...n.value,locale:'fr'},{...n.value,realPaymentsEnabled:true},{...n.value,services:n.value.services.map((s,i)=>i===0?{...s,label:'Billetera'}:s)},{...n.value,services:n.value.services.map((s,i)=>i===1?{...s,state:'read_only',canOpenReadOnlyView:true}:s)}];
 for(const value of altered)a.deepEqual(await client(async()=>json({ok:true,value}),{locale:'es'}).navigation(token(A)),{ok:false,code:'UNAVAILABLE'});
});
