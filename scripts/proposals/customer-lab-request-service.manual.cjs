'use strict';
// Candidate server composition, not an HTTP listener or deployed endpoint.
// One request owns one isolated read-session controller; no shared customer
// identity or cache. A trusted gateway supplies the bearer separately from
// the action body and must enforce admission, TLS, request size and rate limits.
// Use only the approved sandbox transport; never pass DEMO or production tokens.
const {createHostedLabReadSession}=require('./customer-hosted-lab-read-session.manual.cjs');
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const denied=code=>Object.freeze({ok:false,code});
function parseAction(value){
 try{
  if(!value||typeof value!=='object'||![Object.prototype,null].includes(Object.getPrototypeOf(value)))return null;
  const fields=Object.getOwnPropertyDescriptors(value);
  const keys=Reflect.ownKeys(fields);
  if(!Object.hasOwn(fields,'service')||!fields.service.enumerable||!Object.hasOwn(fields.service,'value'))return null;
  const service=fields.service.value;
  if(service==='remittances'){
   if(keys.length!==2||!Object.hasOwn(fields,'orderId')||!fields.orderId.enumerable||!Object.hasOwn(fields.orderId,'value'))return null;
   const orderId=fields.orderId.value;
   return typeof orderId==='string'&&uuid.test(orderId)?{service,orderId}:null;
  }
  return keys.length===1&&['navigation','wallet','digital_coin'].includes(service)?{service}:null;
 }catch{return null;}
}
function createCustomerLabRequestService({environment,locale='es',publishableKey,enrolledActors,fetchImpl,maxActive=8}={}){
 if(environment!=='sandbox'||!['es','en'].includes(locale)||typeof fetchImpl!=='function'||!Number.isInteger(maxActive)||maxActive<1||maxActive>32)throw Error('LAB_REQUEST_CONFIGURATION_REQUIRED');
 if(!Array.isArray(enrolledActors)||enrolledActors.length>10000||!enrolledActors.every(v=>typeof v==='string'&&uuid.test(v))||new Set(enrolledActors).size!==enrolledActors.length)throw Error('INVALID_ENROLLMENT');
 const enrollment=Object.freeze([...enrolledActors]);
 let requests=0,transportActive=0;
 // Retain a separate transport slot until the actual fetch settles even if
 // the per-request timeout returns earlier. The underlying reader owns body
 // cancellation; deployment still requires a gateway-wide connection budget.
 const boundedFetch=async(...args)=>{
  if(transportActive>=maxActive)throw Error('LAB_TRANSPORT_BUSY');
  transportActive++;
  try{return await fetchImpl(...args);}finally{transportActive--;}
 };
 const options={environment,locale,publishableKey,enrolledActors:enrollment,fetchImpl:boundedFetch};
 // Validate configuration at construction without any network request.
 createHostedLabReadSession(options).dispose();
 return Object.freeze({async read(sessionToken,action,signal){
  const input=parseAction(action);
  if(!input)return denied('INVALID_REQUEST');
  if(typeof sessionToken!=='string'||! /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(sessionToken)||sessionToken.length>8192)return denied('AUTH_REQUIRED');
  if(signal!==undefined&&(!signal||typeof signal.aborted!=='boolean'||typeof signal.addEventListener!=='function'||typeof signal.removeEventListener!=='function'))return denied('INVALID_REQUEST');
  if(signal?.aborted||requests>=maxActive)return denied('UNAVAILABLE');
  requests++;
  let host;
  const cancel=()=>host?.dispose();
  try{
   host=createHostedLabReadSession(options);
   signal?.addEventListener('abort',cancel,{once:true});
   if(signal?.aborted){cancel();return denied('UNAVAILABLE');}
   const view=await host.replaceSession(sessionToken);
   if(signal?.aborted)return denied('UNAVAILABLE');
   if(view.sessionState!=='verified')return denied('AUTH_REQUIRED');
   if(input.service==='navigation')return Object.freeze({ok:true,value:view});
   const result=await (input.service==='wallet'?host.readWallet(view):input.service==='digital_coin'?host.readDigitalCoin(view):host.readRemittance(view,input.orderId));
   if(signal?.aborted)return denied('UNAVAILABLE');
   if(result?.ok===true&&!host.isCurrentResult(view,input.service,result))return denied('AUTH_REQUIRED');
   return result;
  }catch{return denied('UNAVAILABLE');}
  finally{signal?.removeEventListener('abort',cancel);host?.dispose();requests--;}
 }});
}
module.exports=Object.freeze({createCustomerLabRequestService});
