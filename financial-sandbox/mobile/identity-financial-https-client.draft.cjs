'use strict';
// Portable HTTPS client candidate for injected, network-free fixtures only.
// Reserved .invalid origin deliberately prevents production deployment.
// No server code, provider SDK, credentials, native storage or monetary writes.
// A real transport must later be independently reviewed on Android.
const {protocol,maxRequestBytes,maxResponseBytes,validRequest,decodeResponse}=
  require('../identity-financial-wire-contract.draft.cjs');
const route='/v1/sandbox/identity/financial/read';
const fail=Object.freeze({ok:false,code:'UNAVAILABLE'});
const deny=Object.freeze({ok:false,code:'DENIED'});
const fixtureToken=v=>typeof v==='string'&&/^fixture-[A-Za-z0-9_-]{1,120}$/.test(v);
function validOrigin(origin){
  try{
    const u=new URL(origin);
    return typeof origin==='string'&&origin===u.origin&&u.protocol==='https:'&&
      u.hostname.endsWith('.invalid')&&u.hostname.length<=253&&
      u.hostname.split('.').every(s=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(s))&&
      !u.username&&!u.password&&!u.port;
  }catch{return false;}
}
function deepFreeze(v){
  if(v&&typeof v==='object'){for(const child of Object.values(v))deepFreeze(child);Object.freeze(v);}
  return v;
}
async function readBody(response,signal){
  const reader=response.body?.getReader();
  if(!reader)throw Error('STREAM_REQUIRED');
  const cancel=()=>{try{Promise.resolve(reader.cancel()).catch(()=>{});}catch{}};
  signal.addEventListener('abort',cancel,{once:true});
  try{
    let size=0;const chunks=[];
    while(true){
      if(signal.aborted)throw Error('ABORTED');
      const {done,value}=await reader.read();
      if(signal.aborted)throw Error('ABORTED');
      if(done)break;
      if(!(value instanceof Uint8Array)||(size+=value.byteLength)>maxResponseBytes)throw Error('SIZE');
      for(const b of value)if(b<32||b>126)throw Error('ASCII_REQUIRED');
      for(let i=0;i<value.length;i+=1024)chunks.push(String.fromCharCode(...value.subarray(i,i+1024)));
    }
    return chunks.join('');
  }catch(e){cancel();throw e;}
  finally{signal.removeEventListener('abort',cancel);reader.releaseLock();}
}
function createSyntheticFinancialHttpsClient({environment,approvedGatewayOrigin,fetchImpl,
  nextRequestId,timeoutMs=10000,maxActive=2}={}){
  if(environment!=='synthetic'||!validOrigin(approvedGatewayOrigin)||
      typeof fetchImpl!=='function'||typeof nextRequestId!=='function'||
      !Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>30000||
      !Number.isInteger(maxActive)||maxActive<1||maxActive>4)throw Error('INVALID_SYNTHETIC_CLIENT');
  const endpoint=approvedGatewayOrigin+route;
  let active=0;
  const used=new Set();
  async function read(token,query,signal){
    if(!fixtureToken(token))return deny;
    if(signal!==undefined&&(!signal||typeof signal.aborted!=='boolean'||
        typeof signal.addEventListener!=='function'||typeof signal.removeEventListener!=='function'))return deny;
    if(signal?.aborted||active>=maxActive||used.size>=4096)return fail;
    let request,body;
    try{
      request={protocol,requestId:nextRequestId(),query};
      if(!validRequest(request))return deny;
      body=JSON.stringify(request);
      if(body.length>maxRequestBytes||/[^\x20-\x7e]/.test(body))return deny;
      // Capture an immutable wire cut before the caller can change its query.
      request=deepFreeze(JSON.parse(body));
      if(!validRequest(request)||used.has(request.requestId))return deny;
      used.add(request.requestId);
    }catch{return deny;}
    const controller=new AbortController();
    active++;
    let timer,stop;
    const deadline=new Promise(resolve=>{
      stop=()=>{resolve(fail);controller.abort();};
      timer=setTimeout(stop,timeoutMs);
      signal?.addEventListener('abort',stop,{once:true});
      if(signal?.aborted)stop();
    });
    const operation=(async()=>{
      try{
        if(controller.signal.aborted)return fail;
        const response=await fetchImpl(endpoint,{
          method:'POST',redirect:'error',cache:'no-store',credentials:'omit',
          headers:{authorization:'Bearer '+token,accept:'application/json',
            'content-type':'application/json','cache-control':'no-store'},
          body,signal:controller.signal
        });
        if(controller.signal.aborted||response?.redirected!==false||response.url!==endpoint||
            response.status!==200||response.headers.get('cache-control')?.trim().toLowerCase()!=='no-store'||
            response.headers.get('content-type')?.trim().toLowerCase()!=='application/json'){
          try{Promise.resolve(response?.body?.cancel()).catch(()=>{});}catch{}
          return fail;
        }
        const raw=await readBody(response,controller.signal);
        if(controller.signal.aborted)return fail;
        const decoded=decodeResponse(request,raw);
        return decoded?deepFreeze(decoded.result):fail;
      }catch{return fail;}
    })().finally(()=>{active--;});
    // A non-cooperative injected transport keeps its slot occupied until
    // completion, even after a timeout. This bounds outstanding work.
    try{return await Promise.race([operation,deadline]);}
    finally{clearTimeout(timer);signal?.removeEventListener('abort',stop);}
  }
  return Object.freeze({read});
}
module.exports=Object.freeze({createSyntheticFinancialHttpsClient,route});
