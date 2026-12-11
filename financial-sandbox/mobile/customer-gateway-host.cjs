'use strict';
// Candidate mobile session host. No live endpoint, persistence, account linking,
// server enrollment or monetary action. Not staged into the accepted APK.
// The caller supplies a trusted build-time gateway configuration and clears the
// host on logout, account change, backgrounding, expiry and component unmount.
const {createCustomerLabClient}=require('../../scripts/proposals/customer-lab-client.manual.cjs');
const {projectCustomerNavigation}=require('../../scripts/proposals/customer-navigation-contract.manual.cjs');
const {validSnapshot}=require('../digital-coin-portfolio-client.cjs');
const {validOrderStatus}=require('../order-status-contract.cjs');
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const services=['wallet','digital_coin','remittances'];
const tokenOk=t=>typeof t==='string'&&t.length<=8192&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(t);
function freeze(value){if(value&&typeof value==='object'){for(const v of Object.values(value))freeze(v);Object.freeze(value);}return value;}
function createCustomerGatewayHost({environment,approvedGatewayOrigin,locale='es',fetchImpl,onChange,onSessionLoss}={}){
 if(typeof onChange!=='function'||typeof onSessionLoss!=='function')throw Error('INVALID_MOBILE_HOST');
 const client=createCustomerLabClient({environment,approvedGatewayOrigin,locale,fetchImpl});
 const closed=state=>projectCustomerNavigation({environment,locale,sessionState:state,services:null});
 const empty=()=>Object.fromEntries(services.map(s=>[s,{state:'idle'}]));
 let token=null,generation=0,disposed=false,verifier=null;
 let current=freeze({revision:0,navigation:closed('signed_out'),views:empty()});
 const active=new Map();
 function publish(navigation,views){
  current=freeze({revision:generation,navigation,views});
  const emitted=current;
  try{onChange(emitted);}catch{/* rendering is not authorization */}
  return emitted;
 }
 function reset(state){
  const rev=++generation;token=null;
  const old=[...active.values()];active.clear();
  const oldVerifier=verifier;verifier=null;
  // Drop all displayed private data before cancelling requests or notifying UI.
  publish(closed(state),empty());
  oldVerifier?.abort();for(const c of old)c.abort();
  return rev;
 }
 function lose(rev){
  if(disposed||rev!==generation)return;
  const next=reset('locked');
  if(!disposed&&generation===next){try{onSessionLoss();}catch{}}
 }
 async function replaceSession(next){
  if(disposed)return current;
  const valid=tokenOk(next),rev=reset(next===null?'signed_out':valid?'verifying':'locked');
  if(disposed||rev!==generation||!valid)return current;
  const controller=new AbortController();verifier=controller;
  try{
   const result=await client.navigation(next,controller.signal);
   if(disposed||rev!==generation||controller.signal.aborted)return current;
   if(result?.ok!==true){lose(rev);return current;}
   token=next;
   publish(result.value,empty());
  }catch{lose(rev);}
  finally{if(verifier===controller)verifier=null;}
  return current;
 }
 function permitted(snapshot,service){
  return !disposed&&token!==null&&snapshot===current&&snapshot.navigation.sessionState==='verified'&&
    snapshot.navigation.services.some(s=>s.id===service&&s.canOpenReadOnlyView===true);
 }
 async function refresh(snapshot,service,orderId){
  if(!services.includes(service)||!permitted(snapshot,service)||active.has(service))return current;
  if(service==='remittances'&&(typeof orderId!=='string'||!uuid.test(orderId)))return current;
  const rev=generation,session=token,controller=new AbortController();
  active.set(service,controller);
  publish(current.navigation,{...current.views,[service]:{state:'loading'}});
  const alive=()=>!disposed&&generation===rev&&active.get(service)===controller&&!controller.signal.aborted;
  if(!alive())return current;
  try{
   const result=await (service==='wallet'?client.wallet(session,controller.signal):service==='digital_coin'?client.digitalCoin(session,controller.signal):client.remittance(session,orderId,controller.signal));
   if(!alive())return current;
   if(result?.ok===false&&result.code==='AUTH_REQUIRED'){lose(rev);return current;}
   let next={state:'error',code:'UNAVAILABLE'};
   if(result?.ok===true){
    const value=JSON.parse(JSON.stringify(result.value));
    if(service==='remittances'&&validOrderStatus(value,orderId))next={state:'ready',value};
    else if(service!=='remittances'){
     const snapshot=JSON.parse(JSON.stringify(result.snapshot));
     if(validSnapshot({...snapshot,portfolio:value}))next={state:'ready',value,snapshot};
    }
   }else if(service==='remittances'&&result?.code==='NOT_FOUND')next={state:'error',code:'NOT_FOUND'};
   if(alive())publish(current.navigation,{...current.views,[service]:next});
  }catch{if(alive())publish(current.navigation,{...current.views,[service]:{state:'error',code:'UNAVAILABLE'}});}
  finally{if(active.get(service)===controller)active.delete(service);}
  return current;
 }
 return Object.freeze({
  current:()=>current,replaceSession,refresh,
  clearRemittance(snapshot){
   if(!permitted(snapshot,'remittances'))return current;
   const old=active.get('remittances');active.delete('remittances');
   publish(current.navigation,{...current.views,remittances:{state:'idle'}});
   old?.abort();return current;
  },
  signOut(){if(!disposed)reset('signed_out');return current;},
  invalidate(){if(!disposed)lose(generation);return current;},
  dispose(){if(!disposed){disposed=true;reset('signed_out');}},
  isCurrent(snapshot){return !disposed&&snapshot===current;}
 });
}
module.exports=Object.freeze({createCustomerGatewayHost});
