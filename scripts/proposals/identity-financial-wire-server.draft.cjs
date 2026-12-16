'use strict';
// Internal synchronous LAB adapter. NOT an HTTP listener or auth provider.
// The trusted server harness supplies the opaque session handle independently
// of the wire body. Never derive a handle, root, role or grant from JSON.
// No credentials, database, network, financial writes or release integration.
const {protocol,maxResponseBytes,decodeRequest,validResponse}=require('../../financial-sandbox/identity-financial-wire-contract.draft.cjs');
const reject=Object.freeze({status:400,body:null});
const unavailable=Object.freeze({status:503,body:null});
function createSyntheticFinancialWireServer({environment,runtime}={}){
  if(environment!=='synthetic'||typeof runtime?.read!=='function')
    throw Error('INVALID_SYNTHETIC_CONFIGURATION');
  function dispatch(handle,body){
    try{
      const request=decodeRequest(body);
      if(!request)return reject;
      // Only the trusted runtime validates session and individual grant.
      // This adapter never accepts credentials or resource-owner assertions.
      const result=handle&&typeof handle==='object'
        ?runtime.read(handle,request.query):{ok:false,code:'DENIED'};
      const response={protocol,requestId:request.requestId,result};
      if(!validResponse(request,response))return unavailable;
      const raw=JSON.stringify(response);
      if(raw.length>maxResponseBytes||/[^\x20-\x7e]/.test(raw))return unavailable;
      // Both denied and successful reads have the same outer status.
      // A future HTTP wrapper must independently set no-store, verify TLS,
      // limit request streams, enforce authentication and reject redirects.
      return Object.freeze({status:200,body:raw});
    }catch{return unavailable;}
  }
  return Object.freeze({dispatch});
}
module.exports=Object.freeze({createSyntheticFinancialWireServer});
