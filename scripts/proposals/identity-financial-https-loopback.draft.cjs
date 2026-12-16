'use strict';
// Disposable Node-only TLS harness. Importing or configuring does not start
// a service. start() must be called explicitly in an authorized validation.
// Never package in Android. No production certificates, tokens or databases.
// The reserved hostname is mapped directly to 127.0.0.1, with no DNS.
const https=require('node:https');
const tls=require('node:tls');
const {Readable}=require('node:stream');
const {createSyntheticFinancialWireServer}=require('./identity-financial-wire-server.draft.cjs');
const {createSyntheticFinancialHttpsHandler}=require('./identity-financial-https-handler.draft.cjs');
const {createSyntheticFinancialHttpsClient,route}=require('../../financial-sandbox/mobile/identity-financial-https-client.draft.cjs');
const {maxRequestBytes}=require('../../financial-sandbox/identity-financial-wire-contract.draft.cjs');
const hostname='financial-lab.invalid',origin='https://'+hostname;
const tokenOk=v=>typeof v==='string'&&/^Bearer fixture-[A-Za-z0-9_-]{1,120}$/.test(v);
function createSyntheticFinancialLoopback({environment,runtime,resolveFixtureToken,
  nextRequestId,certificate,privateKey,ca}={}){
  if(environment!=='synthetic'||typeof nextRequestId!=='function'||
    ![certificate,privateKey,ca].every(v=>typeof v==='string'&&v.length>0&&v.length<=65536))
    throw Error('INVALID_SYNTHETIC_LOOPBACK');
  const wireServer=createSyntheticFinancialWireServer({environment,runtime});
  const {handler}=createSyntheticFinancialHttpsHandler({environment,expectedHost:hostname,
    wireServer,resolveFixtureToken});
  let state='idle',server=null,port=null;
  const sockets=new Set(),requests=new Set();
  function fetchImpl(url,options){
    return new Promise((resolve,reject)=>{
      if(state!=='running'||url!==origin+route||options?.method!=='POST'||
         options.redirect!=='error'||options.cache!=='no-store'||options.credentials!=='omit'||
         !tokenOk(options.headers?.authorization)||typeof options.body!=='string'||
         options.body.length>maxRequestBytes||/[^\x20-\x7e]/.test(options.body)||
         options.signal?.aborted){reject(Error('LOOPBACK_REQUEST_REJECTED'));return;}
      const request=https.request({
        hostname:'127.0.0.1',port,path:route,method:'POST',servername:hostname,
        ca,rejectUnauthorized:true,minVersion:'TLSv1.2',agent:false,
        checkServerIdentity:(_host,cert)=>tls.checkServerIdentity(hostname,cert),
        headers:{host:hostname,authorization:options.headers.authorization,
          accept:'application/json','content-type':'application/json',
          'cache-control':'no-store','content-length':String(Buffer.byteLength(options.body)),
          connection:'close'},signal:options.signal
      },response=>{
        if(state!=='running'||options.signal?.aborted){
          response.destroy();reject(Error('LOOPBACK_CLOSED'));return;
        }
        const headers=Object.freeze({get(name){
          const v=response.headers[String(name).toLowerCase()];
          return typeof v==='string'?v:null;
        }});
        resolve(Object.freeze({url,redirected:false,status:response.statusCode,headers,
          body:Readable.toWeb(response)}));
      });
      requests.add(request);
      request.once('close',()=>requests.delete(request));
      request.on('error',()=>reject(Error('LOOPBACK_TRANSPORT_FAILED')));
      request.end(options.body);
    });
  }
  const client=createSyntheticFinancialHttpsClient({environment,approvedGatewayOrigin:origin,
    fetchImpl,nextRequestId});
  async function start(){
    if(state!=='idle')throw Error('LOOPBACK_ALREADY_USED');
    state='starting';
    try{
      server=https.createServer({key:privateKey,cert:certificate,minVersion:'TLSv1.2',
        maxHeaderSize:8192,headersTimeout:5000,requestTimeout:5000,
        keepAliveTimeout:1000},handler);
      server.maxConnections=8;
      server.on('connection',socket=>{sockets.add(socket);socket.once('close',()=>sockets.delete(socket));});
      await new Promise((resolve,reject)=>{
        const onError=()=>{server.removeListener('listening',onListen);reject(Error('LOOPBACK_START_FAILED'));};
        const onListen=()=>{server.removeListener('error',onError);resolve();};
        server.once('error',onError);server.once('listening',onListen);
        server.listen({host:'127.0.0.1',port:0,exclusive:true});
      });
      const address=server.address();
      if(state!=='starting'||address?.address!=='127.0.0.1'||!Number.isInteger(address.port))
        throw Error('LOOPBACK_BIND_REJECTED');
      port=address.port;state='running';
      return Object.freeze({origin});
    }catch{
      await close();
      throw Error('LOOPBACK_START_FAILED');
    }
  }
  async function close(){
    state='closed';port=null;
    for(const request of requests)request.destroy();
    for(const socket of sockets)socket.destroy();
    if(server?.listening)await new Promise(resolve=>server.close(()=>resolve()));
  }
  function read(token,query,signal){
    if(state!=='running')return Promise.resolve(Object.freeze({ok:false,code:'UNAVAILABLE'}));
    return client.read(token,query,signal);
  }
  return Object.freeze({start,read,close});
}
module.exports=Object.freeze({createSyntheticFinancialLoopback});
