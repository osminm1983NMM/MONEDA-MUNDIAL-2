'use strict';
// Injected transport only; no DNS or remote requests, no real credentials.
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {createSyntheticNativeTransport}=require('../../financial-sandbox/mobile/identity-financial-native-transport.draft.cjs');
const {createSyntheticFinancialHttpsClient,route}=require('../../financial-sandbox/mobile/identity-financial-https-client.draft.cjs');
const origin='https://lab.example.com',logical='https://financial-lab.invalid';
const fail={ok:false,code:'UNAVAILABLE'},wallet={action:'READ_BALANCE'};
let calls=0,mode='valid';
const result={ok:true,mode:'synthetic',kind:'wallet',value:{mode:'sandbox',asset:'DIGITAL_TEST',availableMinor:'1000',reservedMinor:'200',totalMinor:'1200'}};
const expoFetch=async(url,options)=>{
 calls++;
 assert.equal(url,origin+route);assert.equal(options.redirect,'error');assert.equal(options.credentials,'omit');
 assert.equal(options.headers['accept-encoding'],'identity');assert.equal(options.headers['cache-control'],'no-store');
 assert.equal(Object.keys(options.headers).length,5);
 const req=JSON.parse(options.body);
 const raw=JSON.stringify({protocol:req.protocol,requestId:mode==='correlation'?randomUUID():req.requestId,result});
 const headers=new Headers({'content-type':'application/json','cache-control':'no-store','content-length':String(raw.length)});
 if(mode==='large')headers.set('content-length','8193');
 if(mode==='encoded')headers.set('content-encoding','gzip');
 const body=new ReadableStream({start(c){c.enqueue(new Uint8Array(Buffer.from(raw)));c.close();}});
 return {url:mode==='wrong-origin'?'https://lab.other.example.com'+route:url,redirected:mode==='redirect',status:200,headers,body};
};
async function run(){
 assert.throws(()=>createSyntheticNativeTransport({environment:'synthetic',approvedLabOrigin:origin,expoFetch}));
 for(const bad of ['http://lab.example.com','https://example.com','https://lab.example.com:8443','https://lab.example.com/path','https://lab.local']){
  assert.throws(()=>createSyntheticNativeTransport({environment:'synthetic',approvedLabOrigin:bad,explicitlyEnabled:true,expoFetch}));
 }
 console.log('OK 01 explicit opt-in and approved lab origin required');
 const fetchImpl=createSyntheticNativeTransport({environment:'synthetic',approvedLabOrigin:origin,explicitlyEnabled:true,expoFetch});
 const client=createSyntheticFinancialHttpsClient({environment:'synthetic',approvedGatewayOrigin:logical,nextRequestId:randomUUID,fetchImpl});
 assert.deepEqual(await client.read('fixture-A',wallet),result);assert.equal(calls,1);
 console.log('OK 02 strict native request and valid bounded streaming response');
 for(const invalid of ['redirect','wrong-origin','large','encoded','correlation']){mode=invalid;assert.deepEqual(await client.read('fixture-A',wallet),fail);}
 console.log('OK 03 redirects, mismatched origins, excessive lengths, encoding and correlation rejected');
 const before=calls;
 assert.deepEqual(await client.read('real-token',wallet),{ok:false,code:'DENIED'});
 assert.deepEqual(await client.read('fixture-A',{action:'TRANSFER'}),{ok:false,code:'DENIED'});
 const ctrl=new AbortController();ctrl.abort();assert.deepEqual(await client.read('fixture-A',wallet,ctrl.signal),fail);
 assert.equal(calls,before);
 console.log('OK 04 invalid requests and canceled calls never invoke native transport');
 console.log('Completed 4 injected native-boundary checks; actual Android networking not exercised.');
}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});
