'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
const {runHostedCombinedProof}=require('../../scripts/verify-hosted-combined-proof.cjs');
const {buildWalletAcceptanceFixture}=require('../../financial-sandbox/wallet-acceptance-fixture.cjs');
const origin='https://tfamyuqqpenilnovqjpp.supabase.co';
const exportedAt='2026-11-27T12:00:00.000Z',fixture=buildWalletAcceptanceFixture(exportedAt);
const orders=['00000000-0000-4000-8000-000000000181','00000000-0000-4000-8000-000000000182'];
const env={MWD_CONFIRM_HOSTED_COMBINED_PROOF:'YES_AUTHORIZED_SYNTHETIC_ONLY',MWD_LAB_PUBLISHABLE_KEY:'sb_publishable_synthetic_test_only',MWD_LAB_WALLET_EXPORTED_AT:exportedAt,MWD_LAB_A_EMAIL:'a@example.invalid',MWD_LAB_B_EMAIL:'b@example.invalid',MWD_LAB_A_PASSWORD:'fake-a',MWD_LAB_B_PASSWORD:'fake-b',MWD_LAB_A_ORDER:orders[0],MWD_LAB_B_ORDER:orders[1]};
const tokens=['A','B'].map(sub=>'e30.'+Buffer.from(JSON.stringify({iss:origin+'/auth/v1',role:'authenticated',is_anonymous:false,sub})).toString('base64url')+'.test');
function value(i){return {mode:'sandbox',orderId:orders[i],status:'funding_pending',source:{currency:'USD',principalMinor:i?'20000':'10000',feeMinor:i?'250':'150',totalMinor:i?'20250':'10150'},destination:{currency:'HNL',amountMinor:i?'500000':'250000'},acceptedAt:'2026-11-27T12:00:00.000Z'};}
function mock(o={}){
 const active=new Set(),stats={logins:0,logouts:0,calls:0},json=v=>new Response(JSON.stringify(v),{headers:{'content-type':'application/json'}});
 const createAuthClient=(url,key,opts)=>{
  a.equal(url,origin);a.equal(key,env.MWD_LAB_PUBLISHABLE_KEY);a.equal(opts.auth.persistSession,false);a.equal(opts.auth.autoRefreshToken,false);
  let token;
  return {auth:{async signInWithPassword(f){stats.logins++;token=tokens[f.email===env.MWD_LAB_A_EMAIL?0:1];active.add(token);if(o.interruptedLogin)throw Error('SYNTHETIC_INTERRUPTION');return {data:{session:{access_token:token},user:{id:token,is_anonymous:false}},error:null};},async signOut(s){a.equal(s.scope,'local');stats.logouts++;if(o.cleanupFailure)return {error:{message:'synthetic logout failure'}};active.delete(token);if(o.globalLogout)active.clear();return {error:null};}}};
 };
 const fetchImpl=async(url,opts)=>{
  stats.calls++;a.ok(url.startsWith(origin+'/rest/v1/rpc/'));a.equal(opts.redirect,'error');a.ok(opts.signal);
  const token=opts.headers.authorization?.slice(7),i=tokens.indexOf(token),wallet=url.endsWith('mwd_lab_read_wallet_snapshot');
  if(i<0)return new Response(null,{status:o.anonymous404?404:401});
  if(wallet)return json(active.has(token)?{kind:fixture.kind,exportedAt,portfolio:fixture.portfolios[i].portfolio}:null);
  const id=JSON.parse(opts.body).p_order;
  if(o.cross404&&id!==orders[i]&&active.has(token))return new Response(null,{status:404});
  if(o.revoked404&&!active.has(token))return new Response(null,{status:404});
  if(!active.has(token)&&!o.orderReplay)return json(null);
  if(id!==orders[i]&&!o.crossLeak)return json(null);
  return json(value(orders.indexOf(id)));
 };
 return {active,stats,run:(e=env)=>runHostedCombinedProof({env:e,createAuthClient,fetchImpl})};
}
test('combined proof validates both real clients with exactly two synthetic logins',async()=>{const m=mock();a.match(await m.run(),/^PASS:/);a.equal(m.stats.logins,2);a.equal(m.stats.logouts,2);a.equal(m.active.size,0);});
test('combined proof requires explicit authorization before any request',async()=>{const m=mock();await a.rejects(m.run({...env,MWD_CONFIRM_HOSTED_COMBINED_PROOF:''}),/LAB_CONFIGURATION_REQUIRED/);a.equal(m.stats.calls,0);a.equal(m.stats.logins,0);});
for(const [name,o,code] of [
 ['missing anonymous RPC',{anonymous404:true},'HOSTED_RPC_MISSING'],
 ['cross-account remittance leak',{crossLeak:true},'COMBINED_CROSS_ACCOUNT_NOT_DENIED'],
 ['missing cross-account RPC',{cross404:true},'COMBINED_CROSS_ACCOUNT_NOT_DENIED'],
 ['remittance remains readable after wallet revocation',{orderReplay:true},'COMBINED_ORDER_REVOCATION_FAILED'],
 ['missing revoked RPC',{revoked404:true},'COMBINED_ORDER_REVOCATION_FAILED'],
 ['shared logout invalidates unrelated wallet',{globalLogout:true},'UNRELATED_SESSION_LOST']
])test('combined proof rejects '+name,async()=>{const m=mock(o);await a.rejects(m.run(),new RegExp(code));a.equal(m.active.size,0);});

test('combined proof reports failed cleanup after cross-account failure',async()=>{const m=mock({crossLeak:true,cleanupFailure:true});await a.rejects(m.run(),/SESSION_CLEANUP_FAILED/);a.equal(m.stats.logouts,2);});
test('combined proof reports failed cleanup after interrupted login',async()=>{const m=mock({interruptedLogin:true,cleanupFailure:true});await a.rejects(m.run(),/SESSION_CLEANUP_FAILED/);a.equal(m.stats.logins,1);a.equal(m.stats.logouts,1);});
