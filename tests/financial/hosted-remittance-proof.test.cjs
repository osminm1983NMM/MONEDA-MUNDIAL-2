'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
const {runProof,runHostedProof}=require('../../scripts/verify-hosted-remittance-proof.cjs');
const origin='https://tfamyuqqpenilnovqjpp.supabase.co';
const fixtures=[{order:'00000000-0000-4000-8000-000000000181',total:'10150'},{order:'00000000-0000-4000-8000-000000000182',total:'20250'}];
function status(i){return {mode:'sandbox',orderId:fixtures[i].order,status:'funding_pending',source:{currency:'USD',principalMinor:i?'20000':'10000',feeMinor:i?'250':'150',totalMinor:fixtures[i].total},destination:{currency:'HNL',amountMinor:i?'500000':'250000'},acceptedAt:'2026-11-27T12:00:00.000Z'};}
function mock(o={}){
 const revoked=new Set(),cleaned=[];
 return {fixtures,cleaned,anonRead:async()=>!o.anon,signIn:async f=>({token:f.order,userId:o.same?'same':f.order,anonymous:false}),
 signOut:async s=>{cleaned.push(s.token);revoked.add(s.token);if(o.global)revoked.add(fixtures[1].order);},
 read:async(t,id)=>{
  if(revoked.has(t)&&!o.replay)return {ok:false,code:o.outage?'UNAVAILABLE':'NOT_FOUND'};
  if(t!==id&&!o.leak)return {ok:false,code:'NOT_FOUND'};
  const v=status(fixtures.findIndex(f=>f.order===id));if(o.wrong)v.source.totalMinor='1';if(o.wrongSplit){v.source.principalMinor='10001';v.source.feeMinor='149';}if(o.wrongPayout&&id===fixtures[1].order)v.destination.amountMinor='499999';return {ok:true,value:v};
 }};
}
test('remittance proof requires independent revocation and bidirectional isolation',async()=>{const m=mock();a.match(await runProof(m),/^PASS:/);a.ok(m.cleaned.includes(fixtures[0].order)&&m.cleaned.includes(fixtures[1].order));});
for(const [name,o,code] of [
 ['global logout',{global:true},'UNRELATED_SESSION_LOST'],['network failure',{outage:true},'REVOKED_SESSION_NOT_DENIED_0'],
 ['replayed token',{replay:true},'REVOKED_SESSION_NOT_DENIED_0'],['cross-account leak',{leak:true},'CROSS_ACCOUNT_NOT_DENIED_0'],
 ['wrong amount',{wrong:true},'OWNER_OR_AMOUNT_MISMATCH_0'],
 ['same total with wrong principal/fee',{wrongSplit:true},'OWNER_OR_AMOUNT_MISMATCH_0'],['incorrect HNL payout for B',{wrongPayout:true},'OWNER_OR_AMOUNT_MISMATCH_1'],['same identity',{same:true},'DISTINCT_USERS_REQUIRED'],['anonymous access',{anon:true},'ANONYMOUS_NOT_DENIED']
])test('rejects '+name,async()=>{await a.rejects(runProof(mock(o)),new RegExp(code));});
test('partial login closes acquired session',async()=>{const m=mock(),original=m.signIn;m.signIn=async f=>{if(f===fixtures[1])throw Error('LOGIN_FAILED');return original(f);};await a.rejects(runProof(m),/LOGIN_FAILED/);a.deepEqual(m.cleaned,[fixtures[0].order]);});
test('manual runner uses real order client, requires explicit authorization and confines transport',async()=>{
 const env={MWD_CONFIRM_HOSTED_REMITTANCE_PROOF:'YES_AUTHORIZED_SYNTHETIC_ONLY',MWD_LAB_PUBLISHABLE_KEY:'sb_publishable_synthetic_test_only',MWD_LAB_A_EMAIL:'a@example.invalid',MWD_LAB_B_EMAIL:'b@example.invalid',MWD_LAB_A_PASSWORD:'fake-a',MWD_LAB_B_PASSWORD:'fake-b',MWD_LAB_A_ORDER:fixtures[0].order,MWD_LAB_B_ORDER:fixtures[1].order};
 const tokens=['A','B'].map(sub=>'e30.'+Buffer.from(JSON.stringify({iss:origin+'/auth/v1',role:'authenticated',is_anonymous:false,sub})).toString('base64url')+'.test');
 const active=new Set();let calls=0;
 const auth=(url,key,opts)=>{a.equal(url,origin);a.equal(opts.auth.persistSession,false);let token;return {auth:{async signInWithPassword(f){const i=f.email===env.MWD_LAB_A_EMAIL?0:1;token=tokens[i];active.add(token);return {data:{session:{access_token:token},user:{id:String(i),is_anonymous:false}},error:null};},async signOut(o){a.equal(o.scope,'local');active.delete(token);return {error:null};}}};};
 const transport=async(url,opts)=>{calls++;a.equal(url,origin+'/rest/v1/rpc/mwd_lab_read_status');a.equal(opts.redirect,'error');a.ok(opts.signal);const i=tokens.indexOf(opts.headers.authorization?.slice(7));if(i<0)return new Response(null,{status:401});const id=JSON.parse(opts.body).p_order;return new Response(JSON.stringify(active.has(tokens[i])&&id===fixtures[i].order?status(i):null),{headers:{'content-type':'application/json'}});};
 await a.rejects(runHostedProof({env:{...env,MWD_CONFIRM_HOSTED_REMITTANCE_PROOF:''},createAuthClient:auth,fetchImpl:transport}),/LAB_CONFIGURATION_REQUIRED/);a.equal(calls,0);
 a.match(await runHostedProof({env,createAuthClient:auth,fetchImpl:transport}),/^PASS:/);a.equal(active.size,0);
 // A missing hosted endpoint is not a valid cross-account or revocation denial.
 const missingCross=async(url,opts)=>{const i=tokens.indexOf(opts.headers.authorization?.slice(7));return i>=0&&JSON.parse(opts.body).p_order!==fixtures[i].order?new Response(null,{status:404}):transport(url,opts);};
 await a.rejects(runHostedProof({env,createAuthClient:auth,fetchImpl:missingCross}),/CROSS_ACCOUNT_NOT_DENIED_0/);a.equal(active.size,0);
 const missingRevoked=async(url,opts)=>{const t=opts.headers.authorization?.slice(7);return tokens.includes(t)&&!active.has(t)?new Response(null,{status:404}):transport(url,opts);};
 await a.rejects(runHostedProof({env,createAuthClient:auth,fetchImpl:missingRevoked}),/REVOKED_SESSION_NOT_DENIED_0/);a.equal(active.size,0);
 const missingAnonymous=async()=>new Response(null,{status:404});
 await a.rejects(runHostedProof({env,createAuthClient:auth,fetchImpl:missingAnonymous}),/HOSTED_RPC_MISSING/);a.equal(active.size,0);
 const foreign=(u,k,o)=>({auth:{async signInWithPassword(){await o.global.fetch('https://elsewhere.invalid/auth/v1/token');},async signOut(){return {error:null};}}});
 await a.rejects(runHostedProof({env,createAuthClient:foreign,fetchImpl:transport}),/UNAPPROVED_ORIGIN/);
});

test('remittance proof attempts cleanup of both sessions and reports failure',async()=>{
 const m={fixtures:[{order:'a',total:'10150'},{order:'b',total:'20250'}],anonRead:async()=>true,signIn:async f=>({token:f.order,userId:f.order,anonymous:false}),read:async()=>({ok:false,code:'UNAVAILABLE'})};
 const cleaned=[];m.signOut=async s=>{cleaned.push(s.token);throw Error('SYNTHETIC_LOGOUT_FAILURE');};
 await a.rejects(runProof(m),/SESSION_CLEANUP_FAILED/);
 a.deepEqual(cleaned.sort(),['a','b']);
});
