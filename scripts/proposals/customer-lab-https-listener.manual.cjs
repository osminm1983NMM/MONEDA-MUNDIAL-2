'use strict';
// Deployment adapter for the already validated read-only LAB HTTP contract.
// No automatic startup, deployment, public binding, DEMO access or money movement.
// The operator must independently approve the HTTPS origin and reverse proxy.
const https=require('node:https');
const fs=require('node:fs');
const path=require('node:path');
const {isIP}=require('node:net');
const {X509Certificate,createPrivateKey}=require('node:crypto');
const {createSecureContext}=require('node:tls');
const {createCustomerLabHttp,route}=require('./customer-lab-http.manual.cjs');
const labOrigin='https://tfamyuqqpenilnovqjpp.supabase.co';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
function checkedConfig(c){
 const expected=['approvedOrigin','enrolledActors','environment','locale','port','publishableKey','tlsCertPath','tlsKeyPath'].sort();
 if(!c||Object.getPrototypeOf(c)!==Object.prototype||JSON.stringify(Object.keys(c).sort())!==JSON.stringify(expected)||c.environment!=='sandbox'||!['es','en'].includes(c.locale))throw Error('INVALID_GATEWAY_CONFIGURATION');
 let url;try{url=new URL(c.approvedOrigin);}catch{throw Error('INVALID_GATEWAY_ORIGIN');}
 if(typeof c.approvedOrigin!=='string'||url.protocol!=='https:'||url.origin!==c.approvedOrigin||url.href!==url.origin+'/'||url.origin===labOrigin||url.hostname.endsWith('.supabase.co')||url.hostname.endsWith('.supabase.com')||url.username||url.password||url.port)throw Error('INVALID_GATEWAY_ORIGIN');
 // A public candidate needs a distinct DNS name, not an IP or local alias.
 const hostname=url.hostname;
 if(isIP(hostname)||!hostname.includes('.')||hostname.endsWith('.')||hostname.length>253||hostname.split('.').some(label=>!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))||/\.(?:localhost|local|internal|invalid|test|example)$/.test(hostname))throw Error('INVALID_GATEWAY_ORIGIN');
 if(!Number.isInteger(c.port)||c.port<1024||c.port>65535||typeof c.publishableKey!=='string'||!/^sb_publishable_[A-Za-z0-9_-]{16,200}$/.test(c.publishableKey)||!Array.isArray(c.enrolledActors)||!c.enrolledActors.length||c.enrolledActors.length>10000||!c.enrolledActors.every(x=>typeof x==='string'&&uuid.test(x))||new Set(c.enrolledActors).size!==c.enrolledActors.length)throw Error('INVALID_GATEWAY_CONFIGURATION');
 for(const f of [c.tlsCertPath,c.tlsKeyPath])if(typeof f!=='string'||!path.isAbsolute(f))throw Error('ABSOLUTE_TLS_PATH_REQUIRED');
 return Object.freeze({...c,enrolledActors:Object.freeze([...c.enrolledActors])});
}
function privateFile(filename,maxBytes){
 if(typeof filename!=='string'||!path.isAbsolute(filename)||typeof process.getuid!=='function')throw Error('PRIVATE_FILE_REQUIRED');
 const fd=fs.openSync(filename,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
 try{
  const st=fs.fstatSync(fd);
  if(!st.isFile()||st.uid!==process.getuid()||(st.mode&0o077)!==0||st.size<1||st.size>maxBytes)throw Error('PRIVATE_FILE_REQUIRED');
  const b=fs.readFileSync(fd);if(b.length!==st.size||b.length>maxBytes)throw Error('PRIVATE_FILE_CHANGED');return b;
 }finally{fs.closeSync(fd);}
}
// Local certificate checks are necessary but NOT external trust-chain, DNS,
// reverse-proxy verification or approval of a public deployment.
function checkedTls(c,tls){
 if(!tls?.cert||!tls?.key)throw Error('EXPLICIT_TLS_REQUIRED');
 const leaf=new X509Certificate(tls.cert),now=Date.now();
 const from=Date.parse(leaf.validFrom),until=Date.parse(leaf.validTo);
 if(!Number.isFinite(from)||!Number.isFinite(until)||now<from||now>=until||leaf.ca||!leaf.checkHost(new URL(c.approvedOrigin).hostname,{subject:'never',wildcards:false})||!leaf.checkPrivateKey(createPrivateKey(tls.key)))throw Error('INVALID_TLS_IDENTITY');
 createSecureContext({cert:tls.cert,key:tls.key,minVersion:'TLSv1.2'});
}
// Bound the incoming body before converting it into a Fetch Request. Cancelling
// the latter must never destroy the live HTTP socket before an error is sent.
function boundedBody(req,signal){
 return new Promise((resolve,reject)=>{
  let done=false,size=0,timer;
  const chunks=[];
  const finish=(error,value)=>{
   if(done)return;done=true;clearTimeout(timer);
   req.removeListener('data',onData);req.removeListener('end',onEnd);
   req.removeListener('error',onError);signal.removeEventListener('abort',onAbort);
   if(error){req.pause();reject(Error(error));}else resolve(value);
  };
  const onData=chunk=>{
   size+=chunk.length;
   if(size>256){finish('BODY_TOO_LARGE');return;}
   chunks.push(chunk);
  };
  const onEnd=()=>finish(null,Buffer.concat(chunks,size));
  const onError=()=>finish('INVALID_REQUEST');
  const onAbort=()=>finish('INVALID_REQUEST');
  timer=setTimeout(onAbort,3000);
  req.on('error',onError);req.once('end',onEnd);
  signal.addEventListener('abort',onAbort,{once:true});
  if(signal.aborted){onAbort();return;}
  req.on('data',onData);
 });
}
function sendError(res,status,code){
 if(res.destroyed||res.headersSent){res.destroy();return;}
 res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','connection':'close',...(status===401?{'www-authenticate':'Bearer'}:{}),...(status===405?{allow:'POST'}:{})});
 res.end(JSON.stringify({ok:false,code}));
}
function createServer({configuration,tls,fetchImpl}={}){
 const c=checkedConfig(configuration);
 if(typeof fetchImpl!=='function'||!tls?.cert||!tls?.key)throw Error('EXPLICIT_TLS_TRANSPORT_REQUIRED');
 checkedTls(c,tls);
 const expectedHost=new URL(c.approvedOrigin).host;
 const handler=createCustomerLabHttp({environment:c.environment,locale:c.locale,publishableKey:c.publishableKey,enrolledActors:c.enrolledActors,fetchImpl,maxActive:8});
 // Global token bucket per process; upstream must enforce independent
 // per-client and connection rate limits, not trusted forwarded IP headers.
 let tokens=16,last=process.hrtime.bigint(),active=0;
 function admit(){
  const now=process.hrtime.bigint();
  tokens=Math.min(16,tokens+Number(now-last)/1e9*4);last=now;
  if(tokens<1||active>=8)return false;tokens--;active++;return true;
 }
 const server=https.createServer({cert:tls.cert,key:tls.key,minVersion:'TLSv1.2',maxHeaderSize:12288,headersTimeout:5000,requestTimeout:10000,connectionsCheckingInterval:1000,keepAliveTimeout:1000},async(req,res)=>{
  res.setTimeout(30000,()=>res.destroy());
  if(req.socket.remoteAddress!=='127.0.0.1'){sendError(res,403,'UNAVAILABLE');return;}
  if(req.headers.host!==expectedHost||req.url!==route){sendError(res,404,'ROUTE_NOT_FOUND');return;}
  if(req.method!=='POST'){sendError(res,405,'METHOD_NOT_ALLOWED');return;}
  const distinct=req.headersDistinct;
  if(!distinct||Object.values(distinct).some(values=>values.length!==1)||req.headers.cookie||req.headers.upgrade||req.headers.expect||req.headers['content-encoding']||req.headers['transfer-encoding']&&req.headers['content-length']){sendError(res,400,'INVALID_REQUEST');return;}
  if(!admit()){sendError(res,503,'UNAVAILABLE');return;}
  const controller=new AbortController();
  const cancel=()=>{if(!res.writableFinished)controller.abort();};
  req.once('aborted',cancel);res.once('close',cancel);
  try{
   const headers=new Headers();
   for(const name of ['authorization','content-type','content-length','transfer-encoding'])if(typeof req.headers[name]==='string')headers.set(name,req.headers[name]);
   const declared=req.headers['content-length'];
   if(declared!==undefined&&(!/^\d{1,10}$/.test(declared)||Number(declared)>256)){sendError(res,413,'BODY_TOO_LARGE');return;}
   let bodyBytes;
   try{bodyBytes=await boundedBody(req,controller.signal);}
   catch(e){if(!res.destroyed)sendError(res,e.message==='BODY_TOO_LARGE'?413:408,e.message==='BODY_TOO_LARGE'?'BODY_TOO_LARGE':'INVALID_REQUEST');return;}
   if(controller.signal.aborted||res.destroyed)return;
   const request=new Request(c.approvedOrigin+route,{method:'POST',headers,body:bodyBytes,signal:controller.signal});
   const result=await handler(request);
   if(controller.signal.aborted||res.destroyed)return;
   const body=Buffer.from(await result.arrayBuffer());
   if(body.length>1024*1024+1024)throw Error('RESPONSE_TOO_LARGE');
   const output={'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','content-length':String(body.length),'connection':'close'};
   for(const name of ['www-authenticate','allow'])if(result.headers.has(name))output[name]=result.headers.get(name);
   res.writeHead(result.status,output);res.end(body);
  }catch{sendError(res,503,'UNAVAILABLE');}
  finally{active--;req.removeListener('aborted',cancel);res.removeListener('close',cancel);}
 });
 server.maxConnections=32;
 server.maxRequestsPerSocket=1;
 server.on('clientError',(_error,socket)=>socket.destroy());
 server.on('checkContinue',(_req,res)=>sendError(res,417,'INVALID_REQUEST'));
 server.on('checkExpectation',(_req,res)=>sendError(res,417,'INVALID_REQUEST'));
 server.on('upgrade',(_req,socket)=>socket.destroy());
 server.on('connect',(_req,socket)=>socket.destroy());
 return Object.freeze({server,port:c.port});
}
module.exports=Object.freeze({createServer});
if(require.main===module){
 // Only an operator on the approved private host may explicitly start this.
 // Config and keys must remain outside Git and CI; never print their contents.
 try{
  if(process.argv.length!==4||!['--check-lab-gateway-config','--authorize-lab-gateway-start'].includes(process.argv[2])||process.env.GITHUB_ACTIONS==='true'||process.env.CODESPACES==='true')throw Error('PRIVATE_AUTHORIZATION_REQUIRED');
  const c=checkedConfig(JSON.parse(privateFile(process.argv[3],1024*1024).toString('utf8')));
  const tls={cert:privateFile(c.tlsCertPath,1024*1024),key:privateFile(c.tlsKeyPath,1024*1024)};
  const {server,port}=createServer({configuration:c,tls,fetchImpl:globalThis.fetch});
  if(process.argv[2]==='--check-lab-gateway-config'){
   // Constructor and certificate checks only: no listener, DNS or outbound calls.
   console.log('LAB_GATEWAY_LOCAL_CONFIG_VALID_NO_NETWORK');
  }else{
   server.on('error',()=>{console.error('LAB_GATEWAY_START_FAILED');process.exitCode=1;});
   server.listen(port,'127.0.0.1',()=>console.log('LAB_GATEWAY_LOOPBACK_READY'));
  }
 }catch{console.error('LAB_GATEWAY_START_REFUSED');process.exitCode=2;}
}
