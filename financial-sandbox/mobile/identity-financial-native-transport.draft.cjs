'use strict';
// Candidate boundary only. No default endpoint, no global fetch fallback,
// no native certificate overrides, no storage, no production tokens.
// An operator must provision and explicitly approve a dedicated lab domain.
const {route}=require('./identity-financial-https-client.draft.cjs');
const {maxRequestBytes,maxResponseBytes,validRequest}=require('../identity-financial-wire-contract.draft.cjs');
const logical='https://financial-lab.invalid'+route;
function approvedOrigin(value){
  try{
    const u=new URL(value);
    return value===u.origin&&u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&
      /^(?:lab|sandbox|test)(?:-[a-z0-9-]+)?\.[a-z0-9.-]+\.[a-z]{2,63}$/.test(u.hostname)&&
      u.hostname.split('.').every(s=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(s))&&
      !['invalid','test','example','localhost','local'].includes(u.hostname.split('.').pop());
  }catch{return false;}
}
function createSyntheticNativeTransport({environment,approvedLabOrigin,explicitlyEnabled=false,expoFetch}={}){
  if(environment!=='synthetic'||explicitlyEnabled!==true||
     !approvedOrigin(approvedLabOrigin)||typeof expoFetch!=='function')
    throw Error('NATIVE_LAB_DISABLED');
  const physical=approvedLabOrigin+route;
  return async function labFetch(url,options){
    const h=options?.headers,s=options?.signal;
    if(url!==logical||options?.method!=='POST'||options.redirect!=='error'||
       options.credentials!=='omit'||options.cache!=='no-store'||!s||
       s.aborted!==false||typeof s.addEventListener!=='function'||
       !h||!/^Bearer fixture-[A-Za-z0-9_-]{1,120}$/.test(h.authorization)||
       h.accept!=='application/json'||h['content-type']!=='application/json'||
       h['cache-control']!=='no-store'||typeof options.body!=='string'||
       options.body.length>maxRequestBytes||/[^\x20-\x7e]/.test(options.body))
      throw Error('NATIVE_LAB_REQUEST_REJECTED');
    let envelope;
    try{envelope=JSON.parse(options.body);}catch{throw Error('NATIVE_LAB_REQUEST_REJECTED');}
    if(!validRequest(envelope)||JSON.stringify(envelope)!==options.body)
      throw Error('NATIVE_LAB_REQUEST_REJECTED');
    // Forward only fixed headers; never forward arbitrary caller headers.
    // expo/fetch SDK54 passes redirect and credentials to OkHttp. The
    // cache-control header is explicit; don't rely on cache option support.
    const response=await expoFetch(physical,{method:'POST',redirect:'error',
      credentials:'omit',headers:{authorization:h.authorization,
        accept:'application/json','content-type':'application/json','cache-control':'no-store',
        'accept-encoding':'identity'},body:options.body,signal:s});
    const stop=()=>{try{Promise.resolve(response?.body?.cancel()).catch(()=>{});}catch{}};
    if(s.aborted||response?.url!==physical||response.redirected!==false||
       response.status!==200||typeof response.headers?.get!=='function'){
      stop();throw Error('NATIVE_LAB_RESPONSE_REJECTED');
    }
    const headers=response.headers;
    const encoding=headers.get('content-encoding'),length=headers.get('content-length');
    if(headers.get('cache-control')?.trim().toLowerCase()!=='no-store'||
       headers.get('content-type')?.trim().toLowerCase()!=='application/json'||
       (encoding!==null&&encoding?.trim().toLowerCase()!=='identity')||
       (length!==null&&(!/^(0|[1-9][0-9]*)$/.test(length)||
       !Number.isSafeInteger(Number(length))||Number(length)>maxResponseBytes))||
       typeof response.body?.getReader!=='function'){
      stop();throw Error('NATIVE_LAB_RESPONSE_REJECTED');
    }
    // Logical URL is exposed only after exact physical URL and redirect
    // validation. The existing protocol decoder still checks request ID,
    // shape, ASCII and the incremental byte ceiling.
    return Object.freeze({url:logical,redirected:false,status:200,headers,body:response.body});
  };
}
module.exports=Object.freeze({createSyntheticNativeTransport});
