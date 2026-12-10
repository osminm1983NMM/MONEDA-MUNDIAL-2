'use strict';
// Server-only draft; never bundle into Android or expose enrollment lists.
// Reuse the existing LAB verifier: signed bearer is checked by the fixed
// hosted RPC, live session and remittance binding are required, and the
// actor must be explicitly enrolled by the trusted server configuration.
// No DEMO token exchange, email matching, wallet data, or real-money writes.
const {createHostedWalletVerifier}=require('../../financial-sandbox/hosted-wallet-auth.cjs');
const {createCustomerSessionNavigation}=require('./customer-session-navigation.manual.cjs');
function createHostedLabNavigation({environment,locale='es',publishableKey,enrolledActors,fetchImpl}={}){
 if(environment!=='sandbox'||!['es','en'].includes(locale)||typeof fetchImpl!=='function')throw Error('LAB_NAVIGATION_CONFIGURATION_REQUIRED');
 const verifyIdentity=createHostedWalletVerifier({environment,publishableKey,enrolledActors,fetchImpl});
 let active=0;
 async function verifySession(token,signal){
  if(signal.aborted||active>=4)return null;
  active++;
  const controller=new AbortController();
  let timer,abort;
  const deadline=new Promise(resolve=>{
   abort=()=>{resolve(null);controller.abort();};
   timer=setTimeout(abort,10000);
   signal.addEventListener('abort',abort,{once:true});
   if(signal.aborted)abort();
  });
  const operation=(async()=>{
   try{
    if(controller.signal.aborted)return null;
    const identity=await verifyIdentity(token,controller.signal);
    if(controller.signal.aborted||identity?.environment!=='sandbox')return null;
    // These flags only permit navigation to independently authorized readers.
    // They do not assert that a remittance or wallet snapshot actually exists.
    // The wallet allowlist is maintained server-side, not by a mobile client.
    // General cross-product history has no verified authorization contract yet.
    return {environment:'sandbox',locale,sessionState:'verified',services:{
     wallet:'read_only',history:'unavailable',remittances:'read_only',digital_coin:'read_only'
    }};
   }catch{return null;}
  })().finally(()=>{active--;});
  try{return await Promise.race([operation,deadline]);}
  finally{clearTimeout(timer);signal.removeEventListener('abort',abort);}
 }
 return createCustomerSessionNavigation({environment,locale,verifySession});
}
module.exports=Object.freeze({createHostedLabNavigation});
