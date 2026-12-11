'use strict';
// Candidate only: Fetch-compatible HTTP handler, no listener, deploy or Android import.
// The gateway must supply TLS, trusted configuration, header limits and rate limits.
// Never expose this handler to production or accept service configuration from requests.
const {createCustomerLabRequestService}=require('./customer-lab-request-service.manual.cjs');
const {projectCustomerNavigation,SERVICE_IDS}=require('./customer-navigation-contract.manual.cjs');
const {validSnapshot}=require('../../financial-sandbox/digital-coin-portfolio-client.cjs');
const {validOrderStatus}=require('../../financial-sandbox/order-status-contract.cjs');
const {isDeepStrictEqual}=require('node:util');
const route='/v1/sandbox/customer/read';
const maxBody=256,maxWire=1024*1024+1024;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const headers={'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'};
function error(status,code,extra={}){return new Response(JSON.stringify({ok:false,code}),{status,headers:{...headers,...extra}});}
function bounded(task,ms,signal,cancel){
 let timer,stop;
 const deadline=new Promise((_,reject)=>{
  stop=()=>{reject(Error('DEADLINE_OR_ABORT'));cancel();};
  timer=setTimeout(stop,ms);signal.addEventListener('abort',stop,{once:true});
  if(signal.aborted)stop();
 });
 return Promise.race([task,deadline]).finally(()=>{clearTimeout(timer);signal.removeEventListener('abort',stop);});
}
async function parse(request,declared,timeout){
 const reader=request.body?.getReader();if(!reader)throw Error('INVALID_REQUEST');
 const cancel=()=>{void reader.cancel().catch(()=>{});};
 const task=(async()=>{
  let raw='',size=0;
  try{
   while(true){
    const {done,value}=await reader.read();
    if(request.signal.aborted)throw Error('INVALID_REQUEST');
    if(done)break;
    if(!(value instanceof Uint8Array)||(size+=value.byteLength)>maxBody)throw Error('BODY_TOO_LARGE');
    for(const b of value){if(b>127)throw Error('INVALID_REQUEST');raw+=String.fromCharCode(b);}
   }
   if(declared!==null&&size!==Number(declared))throw Error('INVALID_REQUEST');
   // The complete wire grammar excludes duplicate keys, escaped aliases and actor IDs.
   const s=raw.replace(/[ \t\r\n]/g,'');
   if(!/^\{"service":"(?:navigation|wallet|digital_coin)"\}$/.test(s)&&
      !/^\{"service":"remittances","orderId":"[a-f0-9-]{36}"\}$/.test(s))throw Error('INVALID_REQUEST');
   const parsed=JSON.parse(raw);
   if(JSON.stringify(parsed)!==s||(parsed.service==='remittances'&&!uuid.test(parsed.orderId)))throw Error('INVALID_REQUEST');
   return parsed;
  }catch(e){cancel();throw e;}finally{reader.releaseLock();}
 })();
 return bounded(task,timeout,request.signal,cancel);
}
function safeResult(result,action,locale){
 if(result?.ok!==true)return null;
 // Validate detached wire representation, not transport-provided object identity.
 const wire=JSON.stringify(result);
 if(typeof wire!=='string'||Buffer.byteLength(wire)>maxWire)return null;
 const data=JSON.parse(wire);
 if(data.ok!==true)return null;
 if(action.service==='navigation'){
  if(Object.keys(data).length!==2||!Array.isArray(data.value?.services))return null;
  const x=data.value;
  if(x.services.length!==SERVICE_IDS.length||x.services.some((s,i)=>s?.id!==SERVICE_IDS[i]))return null;
  const expected=projectCustomerNavigation({environment:'sandbox',locale,sessionState:'verified',services:Object.fromEntries(x.services.map(s=>[s.id,s.state]))});
  if(expected.sessionState!=='verified'||!isDeepStrictEqual(x,expected)||x.services.some(s=>s.id==='history'?s.state!=='unavailable':s.state!=='read_only'))return null;
 }else if(action.service==='remittances'){
  if(Object.keys(data).length!==2||!validOrderStatus(data.value,action.orderId))return null;
 }else{
  if(Object.keys(data).length!==3||Object.keys(data.snapshot??{}).length!==2||!validSnapshot({...data.snapshot,portfolio:data.value}))return null;
 }
 return wire;
}
function createCustomerLabHttp({environment,locale='es',publishableKey,enrolledActors,fetchImpl,maxActive=8,bodyTimeoutMs=3000,serviceTimeoutMs=23000}={}){
 if(!Number.isInteger(bodyTimeoutMs)||bodyTimeoutMs<1||bodyTimeoutMs>10000||!Number.isInteger(serviceTimeoutMs)||serviceTimeoutMs<1||serviceTimeoutMs>30000)throw Error('INVALID_HTTP_LIMITS');
 const service=createCustomerLabRequestService({environment,locale,publishableKey,enrolledActors,fetchImpl,maxActive});
 let active=0;
 return async request=>{
  if(!(request instanceof Request))return error(400,'INVALID_REQUEST');
  const reject=(status,code,extra)=>{void request.body?.cancel().catch(()=>{});return error(status,code,extra);};
  if(request.signal.aborted)return reject(408,'INVALID_REQUEST');
  const url=new URL(request.url);
  if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)return reject(400,'INVALID_REQUEST');
  if(url.pathname!==route)return reject(404,'ROUTE_NOT_FOUND');
  if(request.method!=='POST')return reject(405,'METHOD_NOT_ALLOWED',{allow:'POST'});
  const token=request.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i)?.[1];
  if(!token||token.length>8192)return reject(401,'AUTH_REQUIRED',{'www-authenticate':'Bearer'});
  if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return reject(415,'UNSUPPORTED_MEDIA_TYPE');
  const size=request.headers.get('content-length');
  if(size!==null&&request.headers.has('transfer-encoding'))return reject(400,'INVALID_REQUEST');
  if(size!==null&&(!/^\d{1,10}$/.test(size)||Number(size)>maxBody))return reject(413,'BODY_TOO_LARGE');
  if(active>=maxActive)return reject(503,'UNAVAILABLE');
  active++;let retained=false;
  try{
   let action;
   try{action=await parse(request,size,bodyTimeoutMs);}
   catch(e){return e.message==='BODY_TOO_LARGE'?error(413,'BODY_TOO_LARGE'):request.signal.aborted||e.message==='DEADLINE_OR_ABORT'?error(408,'INVALID_REQUEST'):error(400,'INVALID_REQUEST');}
   if(request.signal.aborted)return error(408,'INVALID_REQUEST');
   const controller=new AbortController();
   const operation=Promise.resolve().then(()=>controller.signal.aborted?{ok:false,code:'UNAVAILABLE'}:service.read(token,action,controller.signal)).finally(()=>{active--;});
   retained=true;
   const result=await bounded(operation,serviceTimeoutMs,request.signal,()=>controller.abort());
   if(request.signal.aborted)return error(408,'INVALID_REQUEST');
   const wire=safeResult(result,action,locale);
   if(wire!==null)return new Response(wire,{status:200,headers});
   const status={AUTH_REQUIRED:401,INVALID_REQUEST:400,NOT_FOUND:404,UNAVAILABLE:503};
   if(result?.ok===false&&Object.hasOwn(status,result.code))return error(status[result.code],result.code,result.code==='AUTH_REQUIRED'?{'www-authenticate':'Bearer'}:{});
   return error(503,'UNAVAILABLE');
  }catch{return request.signal.aborted?error(408,'INVALID_REQUEST'):error(503,'UNAVAILABLE');}
  finally{if(!retained)active--;}
 };
}
module.exports=Object.freeze({createCustomerLabHttp,route});
