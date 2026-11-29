'use strict';
// One private acceptance session for both LAB services, using only existing synthetic accounts.
const {runProof:runWalletProof}=require('./verify-hosted-wallet-proof.cjs');
const {buildWalletAcceptanceFixture}=require('../financial-sandbox/wallet-acceptance-fixture.cjs');
const {createPortfolioClient}=require('../financial-sandbox/digital-coin-portfolio-client.cjs');
const {createOrderStatusClient}=require('../financial-sandbox/order-status-client.cjs');
const origin='https://tfamyuqqpenilnovqjpp.supabase.co';
const check=(v,c)=>{if(!v)throw Error(c);};
const amounts=[{principal:'10000',fee:'150',total:'10150',payout:'250000'},{principal:'20000',fee:'250',total:'20250',payout:'500000'}];
async function runCombinedProof({exportedAt,fixtures,signIn,signOut,readWallet,readOrder,anonWallet,anonOrder}){
 check(Array.isArray(fixtures)&&fixtures.length===2&&fixtures[0].order!==fixtures[1].order,'LAB_CONFIGURATION_REQUIRED');
 const tokens=new Map();
 return runWalletProof({exportedAt,fixtures,signOut,
  async anonRead(){return await anonWallet()&&await anonOrder(fixtures[0].order)&&await anonOrder(fixtures[1].order);},
  async signIn(f){const s=await signIn(f);if(s?.token)tokens.set(s.token,fixtures.indexOf(f));return s;},
  async read(token){
   const i=tokens.get(token);check(i===0||i===1,'LOGIN_FAILED');
   const wallet=await readWallet(token);
   if(wallet?.ok===true){
    const r=await readOrder(token,fixtures[i].order),e=amounts[i],v=r?.value;
    check(r?.ok===true&&v?.mode==='sandbox'&&v.orderId===fixtures[i].order&&v.status==='funding_pending'&&v.source?.currency==='USD'&&v.source.principalMinor===e.principal&&v.source.feeMinor===e.fee&&v.source.totalMinor===e.total&&v.destination?.currency==='HNL'&&v.destination.amountMinor===e.payout,'COMBINED_ORDER_MISMATCH');
    const cross=await readOrder(token,fixtures[1-i].order);
    check(cross?.ok===false&&cross.code==='NOT_FOUND','COMBINED_CROSS_ACCOUNT_NOT_DENIED');
   }else if(wallet?.ok===false&&wallet.code==='AUTH_REQUIRED'){
    for(const f of fixtures){
     const denied=await readOrder(token,f.order);
     check(denied?.ok===false&&['NOT_FOUND','AUTH_REQUIRED'].includes(denied.code),'COMBINED_ORDER_REVOCATION_FAILED');
    }
   }
   return wallet;
  }
 }).then(()=> 'PASS: both LAB services, exact synthetic snapshots and orders, cross-account denial, independent revocation and continued access for the other user, using two logins only.');
}
async function runHostedCombinedProof({env,createAuthClient,fetchImpl}){
 const key=env.MWD_LAB_PUBLISHABLE_KEY,exportedAt=env.MWD_LAB_WALLET_EXPORTED_AT;
 const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
 const fixtures=['A','B'].map(n=>({email:env['MWD_LAB_'+n+'_EMAIL'],password:env['MWD_LAB_'+n+'_PASSWORD'],order:env['MWD_LAB_'+n+'_ORDER']}));
 check(env.MWD_CONFIRM_HOSTED_COMBINED_PROOF==='YES_AUTHORIZED_SYNTHETIC_ONLY'&&/^sb_publishable_[A-Za-z0-9_-]{16,200}$/.test(key||'')&&fixtures.every(f=>typeof f.email==='string'&&f.email.length>0&&typeof f.password==='string'&&f.password.length>0&&uuid.test(f.order||''))&&fixtures[0].email.toLowerCase()!==fixtures[1].email.toLowerCase()&&fixtures[0].order!==fixtures[1].order&&typeof exportedAt==='string','LAB_CONFIGURATION_REQUIRED');
 buildWalletAcceptanceFixture(exportedAt);
 const boundedFetch=async(url,opts={})=>{
  const t=new URL(typeof url==='string'?url:url.url||url.href);
  if(t.origin!==origin||t.username||t.password)throw Error('UNAPPROVED_ORIGIN');
  const r=await fetchImpl(url,{...opts,redirect:'error',signal:opts.signal?AbortSignal.any([opts.signal,AbortSignal.timeout(10000)]):AbortSignal.timeout(10000)});
  if(t.pathname.startsWith('/rest/v1/rpc/')&&r.status===404){await r.body?.cancel();throw Error('HOSTED_RPC_MISSING');}
  return r;
 };
 const wallet=createPortfolioClient({environment:'sandbox',sandboxOrigin:origin,transport:'hosted-snapshot',publishableKey:key,fetchImpl:boundedFetch});
 const order=createOrderStatusClient({environment:'sandbox',sandboxOrigin:origin,transport:'hosted-rpc',publishableKey:key,fetchImpl:boundedFetch});
 async function anon(rpc,body){
  const r=await boundedFetch(origin+'/rest/v1/rpc/'+rpc,{method:'POST',headers:{apikey:key,'content-type':'application/json'},body:JSON.stringify(body)});
  await r.body?.cancel();return [401,403].includes(r.status);
 }
 return runCombinedProof({exportedAt,fixtures,anonWallet:()=>anon('mwd_lab_read_wallet_snapshot',{}),anonOrder:id=>anon('mwd_lab_read_status',{p_order:id}),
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
  async signOut(s){if(s.closed)return;const {error}=await s.authClient.auth.signOut({scope:'local'});if(error)throw Error('LOGOUT_FAILED');s.closed=true;},
  readWallet:t=>wallet.read(t),readOrder:(t,id)=>order.read({sessionToken:t,orderId:id})
 });
}
module.exports={runCombinedProof,runHostedCombinedProof};
if(require.main===module)runHostedCombinedProof({env:process.env,createAuthClient:(...args)=>require('@supabase/supabase-js').createClient(...args),fetchImpl:globalThis.fetch}).then(console.log).catch(e=>{
 const code=String(e?.message||'');
 console.error(/^(LAB_CONFIGURATION_REQUIRED|LOGIN_FAILED|LOGOUT_FAILED|SESSION_CLEANUP_FAILED|ANONYMOUS_NOT_DENIED|DISTINCT_USERS_REQUIRED|UNRELATED_SESSION_LOST|HOSTED_RPC_MISSING|COMBINED_ORDER_MISMATCH|COMBINED_CROSS_ACCOUNT_NOT_DENIED|COMBINED_ORDER_REVOCATION_FAILED|(?:WALLET_SNAPSHOT_MISMATCH|REVOKED_SESSION_NOT_DENIED)_[01])$/.test(code)?code:'HOSTED_COMBINED_PROOF_FAILED');process.exitCode=1;
});
