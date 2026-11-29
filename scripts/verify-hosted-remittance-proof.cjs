'use strict';
// Authorized synthetic LAB only; no signup, payments or ledger writes.
const {createOrderStatusClient}=require('../financial-sandbox/order-status-client.cjs');
const origin='https://tfamyuqqpenilnovqjpp.supabase.co';
const check=(v,c)=>{if(!v)throw Error(c);};
async function runProof({fixtures,signIn,read,signOut,anonRead}){
 const sessions=[];
 check(Array.isArray(fixtures)&&fixtures.length===2&&fixtures[0].order!==fixtures[1].order,'LAB_CONFIGURATION_REQUIRED');
 try{
  for(const f of fixtures)check(await anonRead(f.order),'ANONYMOUS_NOT_DENIED');
  for(const f of fixtures){
   const s=await signIn(f);if(s)sessions.push(s);
   check(typeof s?.token==='string'&&s.token.length>0&&typeof s.userId==='string'&&s.userId.length>0&&s.anonymous===false,'LOGIN_FAILED');
  }
  check(sessions[0].userId!==sessions[1].userId&&sessions[0].token!==sessions[1].token,'DISTINCT_USERS_REQUIRED');
  async function own(i,code){
   const expected=fixtures[i].total==='10150'?{principal:'10000',fee:'150',payout:'250000'}:fixtures[i].total==='20250'?{principal:'20000',fee:'250',payout:'500000'}:null;
   check(expected,'LAB_CONFIGURATION_REQUIRED');
   const r=await read(sessions[i].token,fixtures[i].order);
   check(r?.ok===true&&r.value.mode==='sandbox'&&r.value.orderId===fixtures[i].order&&r.value.status==='funding_pending'&&r.value.source.currency==='USD'&&r.value.source.totalMinor===fixtures[i].total&&r.value.source.principalMinor===expected.principal&&r.value.source.feeMinor===expected.fee&&r.value.destination.currency==='HNL'&&r.value.destination.amountMinor===expected.payout,code);
  }
  async function denied(i){
   const r=await read(sessions[i].token,fixtures[i].order);
   check(r?.ok===false&&['NOT_FOUND','AUTH_REQUIRED'].includes(r.code),'REVOKED_SESSION_NOT_DENIED_'+i);
  }
  for(let i=0;i<2;i++){
   await own(i,'OWNER_OR_AMOUNT_MISMATCH_'+i);
   const other=await read(sessions[i].token,fixtures[1-i].order);
   check(other?.ok===false&&other.code==='NOT_FOUND','CROSS_ACCOUNT_NOT_DENIED_'+i);
  }
  await signOut(sessions[0]);await denied(0);
  await own(1,'UNRELATED_SESSION_LOST');
  await signOut(sessions[1]);await denied(1);await denied(0);
  return 'PASS: anonymous denial, two own remittances, bidirectional isolation and independent revocation.';
 }finally{
  const cleanup=await Promise.allSettled(sessions.map(s=>Promise.resolve().then(()=>signOut(s))));
  if(cleanup.some(r=>r.status==='rejected'))throw Error('SESSION_CLEANUP_FAILED');
 }
}
async function runHostedProof({env,createAuthClient,fetchImpl}){
 const key=env.MWD_LAB_PUBLISHABLE_KEY;
 const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
 const fixtures=['A','B'].map((name,i)=>({email:env['MWD_LAB_'+name+'_EMAIL'],password:env['MWD_LAB_'+name+'_PASSWORD'],order:env['MWD_LAB_'+name+'_ORDER'],total:i?'20250':'10150'}));
 check(env.MWD_CONFIRM_HOSTED_REMITTANCE_PROOF==='YES_AUTHORIZED_SYNTHETIC_ONLY'&&/^sb_publishable_[A-Za-z0-9_-]{16,200}$/.test(key||'')&&fixtures.every(f=>typeof f.email==='string'&&f.email.length>0&&typeof f.password==='string'&&f.password.length>0&&uuid.test(f.order||''))&&fixtures[0].email.toLowerCase()!==fixtures[1].email.toLowerCase()&&fixtures[0].order!==fixtures[1].order,'LAB_CONFIGURATION_REQUIRED');
 const boundedFetch=async(url,opts={})=>{
  const target=new URL(typeof url==='string'?url:url.url||url.href);
  if(target.origin!==origin||target.username||target.password)throw Error('UNAPPROVED_ORIGIN');
  const response=await fetchImpl(url,{...opts,redirect:'error',signal:opts.signal?AbortSignal.any([opts.signal,AbortSignal.timeout(10000)]):AbortSignal.timeout(10000)});
  // In hosted RPC, an inaccessible order is HTTP 200/null, not HTTP 404.
  // Missing endpoint/gateway errors must never count as privacy or revocation proof.
  if(target.pathname==='/rest/v1/rpc/mwd_lab_read_status'&&response.status===404){
   await response.body?.cancel();throw Error('HOSTED_RPC_MISSING');
  }
  return response;
 };
 const client=createOrderStatusClient({environment:'sandbox',sandboxOrigin:origin,transport:'hosted-rpc',publishableKey:key,fetchImpl:boundedFetch});
 return runProof({fixtures,
  async anonRead(order){
   const response=await boundedFetch(origin+'/rest/v1/rpc/mwd_lab_read_status',{method:'POST',headers:{apikey:key,'content-type':'application/json'},body:JSON.stringify({p_order:order})});
   await response.body?.cancel();
   return [401,403].includes(response.status);
  },
  async signIn(f){
   const authClient=createAuthClient(origin,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:boundedFetch}});
   try{
    const {data,error}=await authClient.auth.signInWithPassword({email:f.email,password:f.password});
    if(error||!data?.session?.access_token||!data?.user?.id||data.user.is_anonymous!==false)throw Error('LOGIN_FAILED');
    return {token:data.session.access_token,userId:data.user.id,anonymous:false,authClient,closed:false};
   }catch(e){
    try{const result=await authClient.auth.signOut({scope:'local'});if(result?.error)throw Error('LOGOUT_FAILED');}
    catch{throw Error('SESSION_CLEANUP_FAILED');}
    throw e;
   }
  },
  read:(token,order)=>client.read({sessionToken:token,orderId:order}),
  async signOut(s){if(s.closed)return;const {error}=await s.authClient.auth.signOut({scope:'local'});if(error)throw Error('LOGOUT_FAILED');s.closed=true;}
 });
}
async function main(){
 console.log(await runHostedProof({env:process.env,createAuthClient:(...args)=>require('@supabase/supabase-js').createClient(...args),fetchImpl:globalThis.fetch}));
}
module.exports={runProof,runHostedProof};
if(require.main===module)main().catch(e=>{
 const code=String(e?.message||'');
 console.error(/^(LAB_CONFIGURATION_REQUIRED|LOGIN_FAILED|LOGOUT_FAILED|SESSION_CLEANUP_FAILED|ANONYMOUS_NOT_DENIED|DISTINCT_USERS_REQUIRED|UNRELATED_SESSION_LOST|(?:OWNER_OR_AMOUNT_MISMATCH|CROSS_ACCOUNT_NOT_DENIED|REVOKED_SESSION_NOT_DENIED)_[01])$/.test(code)?code:'HOSTED_REMITTANCE_PROOF_FAILED');process.exitCode=1;
});
