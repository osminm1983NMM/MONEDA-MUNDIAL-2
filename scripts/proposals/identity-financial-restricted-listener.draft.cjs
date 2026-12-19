'use strict';
// Draft direct TLS listener for an isolated private LAN/VPN only.
// No automatic start, public bind, proxy, DNS provisioning or deployment.
// A separate operator approval and trusted certificate are required.
const https=require('node:https');
const {X509Certificate}=require('node:crypto');
const {isIP}=require('node:net');
const {createRestrictedLabGateway}=require('./identity-financial-restricted-gateway.draft.cjs');
function privateV4(address){
  if(typeof address!=='string'||isIP(address)!==4)return false;
  const [a,b]=address.split('.').map(Number);
  return a===10||(a===172&&b>=16&&b<=31)||(a===192&&b===168);
}
function createRestrictedLabListener({environment,enabled=false,approvedOrigin,localAddress,
  allowedPeers,certificate,privateKey,wireServer,resolveFixtureToken,onClose,lifetimeMs=300000}={}){
  if(environment!=='synthetic'||enabled!==true||!privateV4(localAddress)||
     !Array.isArray(allowedPeers)||allowedPeers.length<1||allowedPeers.length>8||
     !allowedPeers.every(privateV4)||!Number.isSafeInteger(lifetimeMs)||
     lifetimeMs<1000||lifetimeMs>300000||typeof onClose!=='function'||
     ![certificate,privateKey].every(v=>typeof v==='string'&&v.length>0&&v.length<=65536))
    throw Error('PRIVATE_LAB_LISTENER_DISABLED');
  const {handler}=createRestrictedLabGateway({environment,enabled,approvedOrigin,
    localAddress,allowedPeers,wireServer,resolveFixtureToken});
  const hostname=new URL(approvedOrigin).hostname;
  const cert=new X509Certificate(certificate);
  if(!cert.checkHost(hostname,{wildcards:false,subject:'never'})||
    Date.now()<Date.parse(cert.validFrom)||Date.now()>=Date.parse(cert.validTo))
    throw Error('LAB_CERTIFICATE_REJECTED');
  let state='idle',server=null,timer=null,closing=null;
  const sockets=new Set();
  function close(){
    if(closing)return closing;
    state='closed';clearTimeout(timer);
    // Invalidate authority synchronously before disconnecting clients.
    // The supplied callback must revoke all synthetic sessions synchronously.
    let failed=false;
    try{onClose();}catch{failed=true;}
    for(const s of sockets)s.destroy();
    closing=new Promise((resolve,reject)=>{
      const finish=err=>err||failed?reject(Error('LAB_CLOSE_FAILED')):resolve();
      if(server?.listening)server.close(finish);else finish();
    });
    return closing;
  }
  async function start(){
    if(state!=='idle')throw Error('LAB_LISTENER_ALREADY_USED');
    state='starting';
    try{
      server=https.createServer({key:privateKey,cert:certificate,minVersion:'TLSv1.2',
        maxHeaderSize:8192,headersTimeout:5000,requestTimeout:5000,
        keepAliveTimeout:1000,ALPNProtocols:['http/1.1']},(req,res)=>{
        if(state!=='running'){res.writeHead(503,{'connection':'close','cache-control':'no-store'});res.end();return;}
        handler(req,res);
      });
      server.maxConnections=8;server.maxRequestsPerSocket=1;
      server.on('connection',s=>{
        sockets.add(s);s.once('close',()=>sockets.delete(s));
        if(state==='closed'||!allowedPeers.includes(s.remoteAddress)){s.destroy();return;}
        s.setTimeout(6000,()=>s.destroy());
      });
      const rejectExpectation=(_req,res)=>{res.writeHead(417,{'connection':'close','cache-control':'no-store'});res.end();};
      server.on('checkContinue',rejectExpectation);server.on('checkExpectation',rejectExpectation);
      server.on('upgrade',(_req,s)=>s.destroy());server.on('connect',(_req,s)=>s.destroy());
      await new Promise((resolve,reject)=>{
        const fail=()=>{server.removeListener('listening',ready);reject(Error('LAB_BIND_FAILED'));};
        const ready=()=>{server.removeListener('error',fail);resolve();};
        server.once('error',fail);server.once('listening',ready);
        server.listen({host:localAddress,port:443,exclusive:true});
      });
      if(state!=='starting'||server.address()?.address!==localAddress||server.address()?.port!==443){
        if(server.listening)server.close();
        throw Error('LAB_BIND_REJECTED');
      }
      server.on('error',()=>{close().catch(()=>{});});
      state='running';timer=setTimeout(()=>{close().catch(()=>{});},lifetimeMs);
      return Object.freeze({origin:approvedOrigin,mode:'synthetic',readOnly:true});
    }catch{await close().catch(()=>{});throw Error('LAB_START_FAILED');}
  }
  return Object.freeze({start,close});
}
module.exports=Object.freeze({createRestrictedLabListener});
