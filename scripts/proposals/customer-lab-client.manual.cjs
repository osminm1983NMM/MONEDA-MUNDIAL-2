'use strict';
// Portable candidate client. Not imported by the installed Android app.
// Configure only an independently approved LAB gateway at build time.
// Never accept a gateway URL from user input, links or remote discovery.
// No server enrollment, service key, account linking or monetary actions.
const {projectCustomerNavigation}=require('./customer-navigation-contract.manual.cjs');
const {validSnapshot}=require('../../financial-sandbox/digital-coin-portfolio-client.cjs');
const {validOrderStatus}=require('../../financial-sandbox/order-status-contract.cjs');
const route='/v1/sandbox/customer/read';
const issuer='https://tfamyuqqpenilnovqjpp.supabase.co/auth/v1';
const maxBytes=1024*1024+1024;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const fail=code=>Object.freeze({ok:false,code});
// A gateway is distinct from every Supabase project, not only the LAB issuer.
// Keep the canonical HTTPS origin shape aligned with the listener. Synthetic
// .invalid DNS names are retained for injected, network-free test transports.
// This check does not certify DNS, TLS trust or operator approval.
function isGatewayOrigin(value){
 if(typeof value!=='string')return false;
 try{
  const u=new URL(value),host=u.hostname;
  return u.protocol==='https:'&&value===u.origin&&u.href===u.origin+'/'&&!u.username&&!u.password&&!u.port&&
   host.length<=253&&host.includes('.')&&!host.endsWith('.')&&
   host.split('.').every(label=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))&&
   !/^\d+$/.test(host.split('.').at(-1))&&
   !/(?:^|\.)supabase\.(?:co|com)$/.test(host);
 }catch{return false;}
}
function labToken(token){
 if(typeof token!=='string'||token.length>8192||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token))return false;
 // Routing check only; never a signature verification or authorization decision.
 try{
  const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const part=token.split('.')[1];if(part.length%4===1)return false;
  let bits=0,n=0,escaped='';
  for(const ch of part){bits=(bits<<6)|alphabet.indexOf(ch);n+=6;if(n>=8){n-=8;escaped+='%'+((bits>>n)&255).toString(16).padStart(2,'0');}}
  const j=JSON.parse(decodeURIComponent(escaped));
  return j?.iss===issuer&&j.role==='authenticated'&&j.is_anonymous===false;
 }catch{return false;}
}
function exact(x,keys){return x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));}
const verifiedNavigation=locale=>projectCustomerNavigation({environment:'sandbox',locale,sessionState:'verified',services:{wallet:'read_only',history:'unavailable',remittances:'read_only',digital_coin:'read_only'}});
function validResult(data,service,orderId){
 if(!data||data.ok!==true)return false;
 if(service==='navigation'){
  if(!exact(data,['ok','value']))return false;
  if(!['es','en'].includes(data.value?.locale))return false;
  const expected=verifiedNavigation(data.value.locale);
  // The gateway emits this exact canonical representation; reject extra fields,
  // altered permission flags, labels, order or environment.
  return JSON.stringify(data.value)===JSON.stringify(expected);
 }
 if(service==='remittances')return exact(data,['ok','value'])&&validOrderStatus(data.value,orderId);
 return exact(data,['ok','value','snapshot'])&&exact(data.snapshot,['kind','exportedAt'])&&validSnapshot({...data.snapshot,portfolio:data.value});
}
async function readWire(response,signal,limit=maxBytes){
 const reader=response.body?.getReader();if(!reader)throw Error('INVALID_RESPONSE');
 const cancel=()=>{void reader.cancel().catch(()=>{});};
 signal.addEventListener('abort',cancel,{once:true});
 let size=0;const chunks=[];
 try{
  while(true){
   if(signal.aborted)throw Error('ABORTED');
   const {done,value}=await reader.read();
   if(signal.aborted)throw Error('ABORTED');
   if(done)break;
   if(!(value instanceof Uint8Array)||(size+=value.byteLength)>limit)throw Error('INVALID_RESPONSE');
   for(const b of value)if(b>127)throw Error('INVALID_RESPONSE');
   for(let i=0;i<value.length;i+=8192)chunks.push(String.fromCharCode(...value.subarray(i,i+8192)));
  }
  const raw=chunks.join(''),data=JSON.parse(raw);
  if(JSON.stringify(data)!==raw)throw Error('INVALID_RESPONSE');
  return data;
 }catch(e){cancel();throw e;}finally{signal.removeEventListener('abort',cancel);reader.releaseLock();}
}
function createCustomerLabClient({environment,approvedGatewayOrigin,locale='es',fetchImpl,timeoutMs=26000,maxActive=4}={}){
 if(environment!=='sandbox'||typeof fetchImpl!=='function'||typeof approvedGatewayOrigin!=='string'||!['es','en'].includes(locale))throw Error('LAB_CLIENT_CONFIGURATION_REQUIRED');
 if(!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>30000||!Number.isInteger(maxActive)||maxActive<1||maxActive>8)throw Error('INVALID_LIMITS');
 if(!isGatewayOrigin(approvedGatewayOrigin))throw Error('INVALID_GATEWAY_ORIGIN');
 const endpoint=approvedGatewayOrigin+route;
 let active=0;
 async function read(token,service,orderId,signal){
  if(!labToken(token))return fail('AUTH_REQUIRED');
  if(service==='remittances'&&(typeof orderId!=='string'||!uuid.test(orderId)))return fail('INVALID_REQUEST');
  if(signal!==undefined&&(!signal||typeof signal.aborted!=='boolean'||typeof signal.addEventListener!=='function'||typeof signal.removeEventListener!=='function'))return fail('INVALID_REQUEST');
  if(signal?.aborted||active>=maxActive)return fail('UNAVAILABLE');
  active++;
  const controller=new AbortController();
  let timer,stop;
  const deadline=new Promise(resolve=>{
   stop=()=>{resolve(fail('UNAVAILABLE'));controller.abort();};
   timer=setTimeout(stop,timeoutMs);
   signal?.addEventListener('abort',stop,{once:true});
   if(signal?.aborted)stop();
  });
  const operation=(async()=>{
   try{
    if(controller.signal.aborted)return fail('UNAVAILABLE');
    const response=await fetchImpl(endpoint,{method:'POST',redirect:'error',cache:'no-store',credentials:'omit',headers:{authorization:'Bearer '+token,accept:'application/json','content-type':'application/json','cache-control':'no-store'},body:JSON.stringify(service==='remittances'?{service,orderId}:{service}),signal:controller.signal});
    if(controller.signal.aborted||response.redirected||(response.url&&response.url!==endpoint)||response.headers.get('cache-control')?.trim().toLowerCase()!=='no-store'||response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json'){
     void response.body?.cancel().catch(()=>{});return fail('UNAVAILABLE');
    }
    if(response.status!==200){
     // A missing gateway route is not evidence that a customer's order is absent.
     // Accept only the exact bounded error contract emitted by this gateway.
     if(![401,404].includes(response.status)){void response.body?.cancel().catch(()=>{});return fail('UNAVAILABLE');}
     const error=await readWire(response,controller.signal,256);
     if(controller.signal.aborted||!exact(error,['ok','code'])||error.ok!==false)return fail('UNAVAILABLE');
     if(response.status===401&&error.code==='AUTH_REQUIRED'&&response.headers.get('www-authenticate')==='Bearer')return fail('AUTH_REQUIRED');
     if(response.status===404&&service==='remittances'&&error.code==='NOT_FOUND')return fail('NOT_FOUND');
     return fail('UNAVAILABLE');
    }
    const result=await readWire(response,controller.signal);
    if(controller.signal.aborted||!validResult(result,service,orderId))return fail('UNAVAILABLE');
    // Relocalize only an exact, verified server navigation result; permissions
    // remain identical and no client-selected locale affects authorization.
    return service==='navigation'?Object.freeze({ok:true,value:verifiedNavigation(locale)}):result;
   }catch{return fail('UNAVAILABLE');}
  })().finally(()=>{active--;});
  try{return await Promise.race([operation,deadline]);}
  finally{clearTimeout(timer);signal?.removeEventListener('abort',stop);}
 }
 return Object.freeze({
  navigation:(token,signal)=>read(token,'navigation',null,signal),
  wallet:(token,signal)=>read(token,'wallet',null,signal),
  digitalCoin:(token,signal)=>read(token,'digital_coin',null,signal),
  remittance:(token,orderId,signal)=>read(token,'remittances',orderId,signal)
 });
}
module.exports=Object.freeze({createCustomerLabClient,isGatewayOrigin});
