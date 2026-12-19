// Local-only DEMO recovery controller. No networking occurs on import.
// Enable in the mobile UI only after the exact package/redirect is approved,
// the persistent recovery lock is checked before rendering financial views,
// and the flow passes isolated and device acceptance.
const SCHEMES=new Set(['com.monedamundial.app','com.monedamundial.labclosure']);
const MARKER='mwd.demo.password.recovery.v1';
function recoveryRedirect(scheme){
 if(!SCHEMES.has(scheme))throw Error('RECOVERY_SCHEME_INVALID');
 return scheme+'://auth/reset-password';
}
function parseRecoveryLink(raw,scheme){
 if(typeof raw!=='string'||raw.length>4096)return null;
 const expected=recoveryRedirect(scheme);
 let url;
 try{url=new URL(raw);}catch{return null;}
 if(url.protocol!==scheme+':'||url.hostname!=='auth'||url.pathname!=='/reset-password'||
    url.username||url.password||url.port||url.hash||!raw.startsWith(expected+'?'))return null;
 const keys=[...url.searchParams.keys()];
 if(keys.length!==1||keys[0]!=='code')return null;
 const code=url.searchParams.get('code');
 return typeof code==='string'&&/^[A-Za-z0-9_-]{16,512}$/.test(code)?code:null;
}
function createRecoveryController({client,secure,scheme}){
 const redirect=recoveryRedirect(scheme);
 const options={keychainAccessible:secure.WHEN_UNLOCKED_THIS_DEVICE_ONLY};
 let busy=false;
 // Only a successful exchange in this controller may authorize a password change.
 // After restart, a persistent lock permits cancellation/signout, not completion.
 let verifiedRecoveryActor=null;
 async function readLock(){
  if(!await secure.isAvailableAsync())throw Error('RECOVERY_STORAGE_UNAVAILABLE');
  const raw=await secure.getItemAsync(MARKER,options);
  if(raw===null)return false;
  if(raw!=='locked')throw Error('RECOVERY_LOCK_INVALID');
  return true;
 }
 async function lock(){
  await secure.setItemAsync(MARKER,'locked',options);
  if(!await readLock())throw Error('RECOVERY_LOCK_NOT_SAVED');
 }
 async function clearAfterLogout(){
  const logout=await client.auth.signOut({scope:'local'});
  if(logout.error)throw Error('RECOVERY_SIGNOUT_UNCONFIRMED');
  const session=await client.auth.getSession();
  if(session.error||session.data?.session!==null)throw Error('RECOVERY_SIGNOUT_UNCONFIRMED');
  await secure.deleteItemAsync(MARKER,options);
  if(await readLock())throw Error('RECOVERY_LOCK_NOT_CLEARED');
 }
 async function serial(work){
  if(busy)throw Error('RECOVERY_BUSY');
  busy=true;
  try{return await work();}finally{busy=false;}
 }
 return Object.freeze({
  readLock,
  request:email=>serial(async()=>{
   if(typeof email!=='string'||email.length>254||!/^\S+@\S+\.\S+$/.test(email))
    throw Error('RECOVERY_EMAIL_INVALID');
   if(await readLock())throw Error('RECOVERY_ALREADY_LOCKED');
   const session=await client.auth.getSession();
   if(session.error||session.data?.session!==null)throw Error('RECOVERY_SIGNIN_ACTIVE');
   const result=await client.auth.resetPasswordForEmail(email,{redirectTo:redirect});
   if(result.error)throw Error('RECOVERY_REQUEST_FAILED');
  }),
  exchange:raw=>serial(async()=>{
   const code=parseRecoveryLink(raw,scheme);
   if(!code)throw Error('RECOVERY_LINK_INVALID');
   // Persist the restriction BEFORE the SDK can establish a recovery session.
   // A crash or malformed exchange leaves financial access locked.
   if(await readLock())throw Error('RECOVERY_ALREADY_LOCKED');
   const prior=await client.auth.getSession();
   if(prior.error||prior.data?.session!==null)throw Error('RECOVERY_SIGNIN_ACTIVE');
   verifiedRecoveryActor=null;
   await lock();
   const result=await client.auth.exchangeCodeForSession(code);
   const actor=result.data?.session?.user?.id;
   if(result.error||result.data?.redirectType!=='recovery'||!actor)
    throw Error('RECOVERY_EXCHANGE_UNVERIFIED');
   const verified=await client.auth.getUser();
   if(verified.error||verified.data?.user?.id!==actor)throw Error('RECOVERY_ACTOR_UNVERIFIED');
   verifiedRecoveryActor=actor;
   return actor;
  }),
  complete:(actor,password)=>serial(async()=>{
   if(!await readLock()||typeof actor!=='string'||!actor||actor!==verifiedRecoveryActor||
      typeof password!=='string'||password.length<8||password.length>128)
    throw Error('RECOVERY_INPUT_INVALID');
   const verified=await client.auth.getUser();
   if(verified.error||verified.data?.user?.id!==actor)throw Error('RECOVERY_ACTOR_UNVERIFIED');
   const result=await client.auth.updateUser({password});
   if(result.error||result.data?.user?.id!==actor)throw Error('RECOVERY_UPDATE_UNVERIFIED');
   verifiedRecoveryActor=null;
   await clearAfterLogout();
  }),
  // Explicit cancellation; never deletes the lock while a session remains.
  cancel:()=>serial(async()=>{verifiedRecoveryActor=null;if(await readLock())await clearAfterLogout();})
 });
}
module.exports={recoveryRedirect,parseRecoveryLink,createRecoveryController};
