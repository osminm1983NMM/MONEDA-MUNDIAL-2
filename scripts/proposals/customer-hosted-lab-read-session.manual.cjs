'use strict';
// Server-only draft. One instance per isolated customer session context,
// NEVER a shared server singleton. No persistence or account linking.
// All private reads use existing independently authorized LAB endpoints.
const {createHostedLabNavigation}=require('./customer-hosted-lab-navigation.manual.cjs');
const {createPortfolioClient}=require('../../financial-sandbox/digital-coin-portfolio-client.cjs');
const {createOrderStatusClient}=require('../../financial-sandbox/order-status-client.cjs');
const origin='https://tfamyuqqpenilnovqjpp.supabase.co';
const fail=code=>Object.freeze({ok:false,code});
function createHostedLabReadSession({environment,locale='es',publishableKey,enrolledActors,fetchImpl}={}){
 const nav=createHostedLabNavigation({environment,locale,publishableKey,enrolledActors,fetchImpl});
 const opts={environment,sandboxOrigin:origin,publishableKey,fetchImpl,maxActive:4};
 const portfolio=createPortfolioClient({...opts,transport:'hosted-snapshot'});
 const orders=createOrderStatusClient({...opts,transport:'hosted-rpc'});
 let epoch=0,token=null,disposed=false;
 const active=new Set();
 function clear(){
  const revision=++epoch;token=null;
  const old=[...active];active.clear();
  for(const c of old)c.abort();
  return revision;
 }
 async function replaceSession(next){
  if(disposed)return nav.current();
  const revision=clear();
  const view=await nav.replaceSession(next);
  if(!disposed&&epoch===revision&&view===nav.current()&&view.sessionState==='verified')token=next;
  return nav.current();
 }
 function signOut(){clear();return nav.signOut();}
 function invalidate(){clear();return nav.invalidate();}
 function dispose(){if(!disposed){disposed=true;clear();nav.dispose();}}
 async function read(snapshot,service,invoke){
  if(disposed||!token||!nav.canOpenReadOnlyView(snapshot,service))return fail('AUTH_REQUIRED');
  if(active.size>=4)return fail('UNAVAILABLE');
  const revision=epoch,session=token,controller=new AbortController();
  active.add(controller);
  try{
   const result=await invoke(session,controller.signal);
   if(disposed||epoch!==revision||controller.signal.aborted||!nav.canOpenReadOnlyView(snapshot,service))return fail('AUTH_REQUIRED');
   if(result?.ok===false&&result.code==='AUTH_REQUIRED'){invalidate();return fail('AUTH_REQUIRED');}
   // No cache or durable copy. Only exact, current-session client results are returned.
   return result;
  }catch{return fail('UNAVAILABLE');}
  finally{active.delete(controller);}
 }
 return Object.freeze({current:nav.current,replaceSession,signOut,invalidate,dispose,
  readWallet(snapshot){return read(snapshot,'wallet',(session,signal)=>portfolio.read(session,signal));},
  readDigitalCoin(snapshot){return read(snapshot,'digital_coin',(session,signal)=>portfolio.read(session,signal));},
  readRemittance(snapshot,orderId){return read(snapshot,'remittances',(sessionToken,signal)=>orders.read({sessionToken,orderId},signal));}
 });
}
module.exports=Object.freeze({createHostedLabReadSession});
