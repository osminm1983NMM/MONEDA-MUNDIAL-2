'use strict';
// Real local GoTrue + PostgREST integration. Never targets a hosted project.
const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const origin=process.env.API_URL,key=process.env.ANON_KEY;
if(process.env.CI!=='true'||origin!=='http://127.0.0.1:54321'||!key)throw Error('LOCAL_CI_REQUIRED');
async function request(path,body,token){
 const r=await fetch(origin+path,{method:'POST',headers:{apikey:key,Authorization:'Bearer '+(token||key),'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
 const raw=await r.text();let data=null;try{data=JSON.parse(raw)}catch{}
 return {status:r.status,data};
}
function ok(r,label){assert.ok(r.status>=200&&r.status<300,label+' status '+r.status);return r.data;}
function denied(r,label){assert.ok([400,401,403,404].includes(r.status),label+' status '+r.status);}
async function login(){
 const email='fixture-'+randomUUID()+'@example.com',password=randomUUID()+'Aa1!';
 ok(await request('/auth/v1/signup',{email,password}),'signup');
 const t=ok(await request('/auth/v1/token?grant_type=password',{email,password}),'login');
 assert.ok(typeof t.access_token==='string'&&t.user?.id,'missing session');
 return t.access_token;
}
const rpc=(name,args,token)=>request('/rest/v1/rpc/mwd_demo_reservation_'+name+'_v1',args,token);
async function main(){
 const a=await login(),b=await login();
 denied(await rpc('wallet',{},null),'anonymous wallet');
 assert.equal(ok(await rpc('wallet',{},a),'wallet').available_cents,10000);
 const id=ok(await rpc('create',{p_request:randomUUID(),p_amount_cents:3000},a),'create').id;
 assert.equal(ok(await rpc('wallet',{},a),'after hold').available_cents,7000);
 assert.equal(ok(await rpc('wallet',{},b),'other wallet').available_cents,10000);
 assert.equal(ok(await rpc('list',{},b),'other history').items.length,0);
 denied(await rpc('cancel',{p_id:id},b),'cross-owner cancellation');
 assert.equal(ok(await rpc('cancel',{p_id:id},a),'cancel').status,'cancelled');
 assert.equal(ok(await rpc('wallet',{},a),'after cancel').available_cents,10000);
 ok(await request('/auth/v1/logout?scope=local',{},a),'logout');
 for(const [name,args] of [['wallet',{}],['list',{}],['create',{p_request:randomUUID(),p_amount_cents:100}],['cancel',{p_id:id}]]){
  const r=await rpc(name,args,a);
  assert.ok([401,403].includes(r.status),'revoked '+name+' status '+r.status);
 }
 assert.equal(ok(await rpc('wallet',{},b),'unaffected session').available_cents,10000);
 console.log('PASS: local Auth login, signed JWT, PostgREST ownership, cancellation and revoked-session denial');
}
main().catch(e=>{console.error('Local Auth integration failed:',e instanceof assert.AssertionError?e.message:'unexpected transport or runtime error');process.exitCode=1;});
