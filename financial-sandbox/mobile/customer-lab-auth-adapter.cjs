'use strict';
// Trusted build-owned adapter. Only LAB auth, never database or realtime APIs.
// The gateway origin is separate and must be independently approved.
// Supabase JS 2.119.2 is already pinned in package-lock.json.
const origin='https://tfamyuqqpenilnovqjpp.supabase.co';
function createLabAuthFactory({createClient,publishableKey,fetchImpl}={}){
 if(typeof createClient!=='function'||typeof fetchImpl!=='function'||typeof publishableKey!=='string'||!/^sb_publishable_[A-Za-z0-9_-]{16,256}$/.test(publishableKey))throw Error('INVALID_LAB_AUTH_CONFIGURATION');
 return function createLabAuth(){
  const client=createClient(origin,publishableKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:fetchImpl}});
  const auth=client?.auth;
  if(typeof auth?.signInWithPassword!=='function'||typeof auth?.signOut!=='function')throw Error('INVALID_LAB_AUTH_CLIENT');
  let started=false,retired=false,closing=null;
  return Object.freeze({
   async signInWithPassword(credentials){
    if(started||retired)throw Error('AUTH_ADAPTER_ALREADY_USED');
    started=true;
    return auth.signInWithPassword(credentials);
   },
   signOut(options){
    if(options?.scope!=='local')throw Error('LOCAL_SCOPE_REQUIRED');
    retired=true;
    if(!closing)closing=Promise.resolve().then(()=>auth.signOut({scope:'local'})).finally(()=>{
     // Local SDK cleanup is not proof of server-side session invalidation.
     try{auth.dispose?.();}catch{}
    });
    return closing;
   }
  });
 };
}
module.exports=Object.freeze({createLabAuthFactory});
