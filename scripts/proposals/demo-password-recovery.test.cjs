// Manual, synthetic, no network. Not executed by this commit.
const test=require('node:test');
const assert=require('node:assert/strict');
const {parseRecoveryLink,createRecoveryController}=require('../../password-recovery');
const scheme='com.monedamundial.labclosure';
const code='synthetic_code_123456789';
const url=scheme+'://auth/reset-password?code='+code;
function fixture(){
 const records=new Map();
 let session=null,updates=0,exchanges=0;
 const secure={WHEN_UNLOCKED_THIS_DEVICE_ONLY:1,isAvailableAsync:async()=>true,
  getItemAsync:async k=>records.get(k)??null,setItemAsync:async(k,v)=>{records.set(k,v);},
  deleteItemAsync:async k=>{records.delete(k);}};
 const actor='11111111-1111-4111-8111-111111111111';
 const client={auth:{
  getSession:async()=>({data:{session},error:null}),
  getUser:async()=>({data:{user:session?.user??null},error:null}),
  exchangeCodeForSession:async()=>{exchanges++;session={user:{id:actor}};return {data:{session,redirectType:'recovery'},error:null};},
  updateUser:async()=>{updates++;return {data:{user:session.user},error:null};},
  signOut:async()=>{session=null;return {error:null};},
  resetPasswordForEmail:async()=>({error:null})
 }};
 return {secure,client,actor,records,counts:()=>({updates,exchanges}),controller:()=>createRecoveryController({client,secure,scheme})};
}
test('only exact candidate scheme and one code are accepted',()=>{
 assert.equal(parseRecoveryLink(url,scheme),code);
 for(const invalid of [url.replace(scheme,'com.monedamundial.app'),url+'&code='+code,
  url+'#access_token=synthetic',url.replace('/reset-password','/other'),url+'&next=other'])
  assert.equal(parseRecoveryLink(invalid,scheme),null);
});
test('verified exchange binds actor; successful password change requires signout before unlocking',async()=>{
 const f=fixture(),c=f.controller();
 assert.equal(await c.exchange(url),f.actor);
 assert.equal(await c.readLock(),true);
 await assert.rejects(c.complete('other-actor','synthetic-password'),/RECOVERY_INPUT_INVALID/);
 assert.equal(f.counts().updates,0);
 await c.complete(f.actor,'synthetic-password');
 assert.equal(await c.readLock(),false);
 assert.equal((await f.client.auth.getSession()).data.session,null);
});
test('restart preserves lock but cannot authorize a password change',async()=>{
 const f=fixture();await f.controller().exchange(url);
 const resumed=f.controller();
 assert.equal(await resumed.readLock(),true);
 await assert.rejects(resumed.complete(f.actor,'synthetic-password'),/RECOVERY_INPUT_INVALID/);
 await resumed.cancel();
 assert.equal(await resumed.readLock(),false);
});
test('unexpected exchange type leaves persistent lock but cannot authorize password change',async()=>{
 const f=fixture(),original=f.client.auth.exchangeCodeForSession;
 f.client.auth.exchangeCodeForSession=async()=>{const result=await original();result.data.redirectType='signup';return result;};
 const c=f.controller();
 await assert.rejects(c.exchange(url),/RECOVERY_EXCHANGE_UNVERIFIED/);
 assert.equal(await c.readLock(),true);
 await assert.rejects(c.complete(f.actor,'synthetic-password'),/RECOVERY_INPUT_INVALID/);
 assert.equal(f.counts().updates,0);
});
test('signout failure preserves recovery lock',async()=>{
 const f=fixture(),c=f.controller();
 await c.exchange(url);
 f.client.auth.signOut=async()=>({error:Error('synthetic failure')});
 await assert.rejects(c.complete(f.actor,'synthetic-password'),/RECOVERY_SIGNOUT_UNCONFIRMED/);
 assert.equal(await c.readLock(),true);
});
