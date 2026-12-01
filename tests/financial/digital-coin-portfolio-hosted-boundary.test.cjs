'use strict';
const {test}=require('node:test');
const a=require('node:assert/strict');
const {createPortfolioClient:create}=require('../../financial-sandbox/digital-coin-portfolio-client.cjs');
const origin='https://tfamyuqqpenilnovqjpp.supabase.co';
const publishableKey='sb_publishable_fixtureonly123456789';
const token=(patch={})=>['e30',Buffer.from(JSON.stringify({iss:origin+'/auth/v1',role:'authenticated',is_anonymous:false,...patch})).toString('base64url'),'fixture'].join('.');
const portfolio={mode:'sandbox',assets:[{asset:'DIGITAL_TEST',availableMinor:'10',reservedMinor:'2',totalMinor:'12'},{asset:'COIN_TEST',availableMinor:'3',reservedMinor:'0',totalMinor:'3'}],pendingRedemptionUsdMinor:'0',conversions:[]};
const snapshot={kind:'immutable_wallet_snapshot',exportedAt:'2026-12-01T00:00:00.000Z',portfolio};
const response=(body,status=200)=>new Response(body,{status,headers:{'content-type':'application/json'}});
const client=fetchImpl=>create({environment:'sandbox',sandboxOrigin:origin,transport:'hosted-snapshot',publishableKey,fetchImpl});
// These unsigned synthetic tokens test local routing only, not server JWT verification.
test('hosted client uses only configured LAB read endpoint and preserves snapshot timestamp',async()=>{
 const t=token();const c=client(async(url,options)=>{
  a.equal(url,origin+'/rest/v1/rpc/mwd_lab_read_wallet_snapshot');a.equal(options.method,'POST');a.equal(options.body,'{}');a.equal(options.redirect,'error');a.equal(options.headers.apikey,publishableKey);a.equal(options.headers.authorization,'Bearer '+t);
  return response(JSON.stringify(snapshot,null,2));
 });
 a.deepEqual(await c.read(t),{ok:true,value:portfolio,snapshot:{kind:snapshot.kind,exportedAt:snapshot.exportedAt}});
});
test('foreign issuer, anonymous and non-authenticated roles never call the mock network',async()=>{
 let calls=0;const c=client(async()=>{calls++;return response(JSON.stringify(snapshot));});
 for(const patch of [{iss:'https://other.invalid/auth/v1'},{is_anonymous:true},{role:'service_role'},{role:'anon'}])a.deepEqual(await c.read(token(patch)),{ok:false,code:'AUTH_REQUIRED'});
 a.equal(calls,0);
});
test('missing snapshot and server access denial do not expose balances',async()=>{
 for(const [body,status] of [['null',200],['{}',401],['{}',403]])a.deepEqual(await client(async()=>response(body,status)).read(token()),{ok:false,code:'AUTH_REQUIRED'});
});
test('invalid snapshot time, duplicate keys and inconsistent amounts fail closed',async()=>{
 const invalid=[JSON.stringify({...snapshot,exportedAt:'2026-02-30T00:00:00.000Z'}),JSON.stringify(snapshot).replace('"kind":','"kind":"immutable_wallet_snapshot","kind":'),JSON.stringify({...snapshot,portfolio:{...portfolio,assets:[{...portfolio.assets[0],totalMinor:'13'},portfolio.assets[1]]}})];
 for(const body of invalid)a.deepEqual(await client(async()=>response(body)).read(token()),{ok:false,code:'UNAVAILABLE'});
});
test('hosted configuration rejects foreign host and secret-style key',()=>{
 for(const patch of [{sandboxOrigin:'https://other.invalid'},{publishableKey:'sb_secret_fixtureonly123456789'}])a.throws(()=>create({environment:'sandbox',sandboxOrigin:origin,transport:'hosted-snapshot',publishableKey,fetchImpl:async()=>{throw Error('unexpected call');},...patch}),/INVALID_HOSTED_CONFIG/);
});
