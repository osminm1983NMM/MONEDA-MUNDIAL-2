'use strict';
// Direct TLS rehearsal gateway; not a listener or deployment.
// Explicit operator configuration only; no proxy headers, DNS lookups,
// production credentials, persistence, or financial mutations.
const {isIP}=require('node:net');
const {maxRequestBytes,maxResponseBytes,decodeRequest,decodeResponse}=require('../../financial-sandbox/identity-financial-wire-contract.draft.cjs');
const route='/v1/sandbox/identity/financial/read';
// This draft deliberately supports only canonical RFC1918 IPv4 endpoints.
// IP checks complement, but cannot replace, VM/network isolation and TLS.
function privateLabIPv4(value){
  if(typeof value!=='string'||isIP(value)!==4)return false;
  const [a,b,c,d]=value.split('.').map(Number);
  if([a,b,c,d].join('.')!==value)return false;
  return a===10||(a===172&&b>=16&&b<=31)||(a===192&&b===168);
}
function createRestrictedLabGateway({environment,enabled=false,approvedOrigin,
  localAddress,allowedPeers,wireServer,resolveFixtureToken,isOpen,bodyTimeoutMs=3000,maxActive=4}={}){
  let host;
  try{
    const u=new URL(approvedOrigin);
    if(u.origin===approvedOrigin&&u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&
      /^(lab|sandbox|test)(-[a-z0-9-]+)?\.[a-z0-9.-]+\.[a-z]{2,63}$/.test(u.hostname)&&
      u.hostname.split('.').every(s=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(s))&&
      !/(?:^|\.)(supabase\.co|supabase\.in|supabase\.com|invalid|test|example|localhost|local)$/.test(u.hostname))
      host=u.hostname;
  }catch{}
  if(environment!=='synthetic'||enabled!==true||!host||
    !privateLabIPv4(localAddress)||
    !Array.isArray(allowedPeers)||allowedPeers.length<1||allowedPeers.length>8||
    !allowedPeers.every(p=>privateLabIPv4(p)&&p!==localAddress)||
    new Set(allowedPeers).size!==allowedPeers.length||
    typeof wireServer?.dispatch!=='function'||typeof resolveFixtureToken!=='function'||typeof isOpen!=='function'||
    !Number.isSafeInteger(bodyTimeoutMs)||bodyTimeoutMs<1||bodyTimeoutMs>5000||
    !Number.isSafeInteger(maxActive)||maxActive<1||maxActive>8)throw Error('LAB_GATEWAY_DISABLED');
  const peers=new Set(allowedPeers);
  let active=0;
  function open(){try{return isOpen()===true;}catch{return false;}}
  function reply(res,status,body=''){
    if(res.destroyed||res.writableEnded)return;
    res.writeHead(status,{'content-type':'application/json','cache-control':'no-store',
      'content-length':String(Buffer.byteLength(body,'ascii')),
      'x-content-type-options':'nosniff','connection':'close'});
    res.end(body);
  }
  function handler(req,res){
    if(!open()){reply(res,503);return;}
    if(req.aborted||req.destroyed||res.destroyed||res.writableEnded)return;
    // Never trust a forwarding header as the network identity.
    const socket=req.socket;
    if(socket?.encrypted!==true||!['TLSv1.2','TLSv1.3'].includes(socket.getProtocol?.())||
      socket.servername!==host||socket.localAddress!==localAddress||
      !peers.has(socket.remoteAddress)||req.httpVersion!=='1.1'){
      reply(res,403);return;
    }
    if(req.method!=='POST'||req.url!==route){reply(res,404);return;}
    const raw=req.rawHeaders;
    if(!Array.isArray(raw)||raw.length%2||raw.length>48){reply(res,400);return;}
    const headers=new Map();
    for(let i=0;i<raw.length;i+=2){
      const name=raw[i].toLowerCase();
      if(headers.has(name)||['transfer-encoding','content-encoding','expect','cookie','forwarded'].includes(name)||
        name.startsWith('x-forwarded-')){reply(res,400);return;}
      headers.set(name,raw[i+1]);
    }
    const length=headers.get('content-length'),auth=headers.get('authorization');
    if(headers.get('host')!==host||headers.get('content-type')!=='application/json'||
      headers.get('cache-control')!=='no-store'||headers.get('accept')!=='application/json'||
      (headers.has('accept-encoding')&&headers.get('accept-encoding')!=='identity')){
      reply(res,400);return;
    }
    if(typeof length!=='string'||!/^[1-9][0-9]{0,3}$/.test(length)||Number(length)>maxRequestBytes){
      reply(res,413);return;
    }
    if(active>=maxActive){reply(res,503);return;}
    active++;
    let done=false,size=0,chunks=[],timer;
    function cleanup(){
      if(done)return false;
      done=true;active--;clearTimeout(timer);chunks=[];
      req.removeListener('data',onData);req.removeListener('end',onEnd);
      req.removeListener('aborted',onAbort);res.removeListener('close',onAbort);
      return true;
    }
    function stop(status){if(cleanup())reply(res,status);}
    function onAbort(){cleanup();}
    function onData(chunk){
      if(done)return;
      if(!open()){stop(503);return;}
      if(!Buffer.isBuffer(chunk)||(size+=chunk.length)>Number(length)||size>maxRequestBytes){
        stop(413);return;
      }
      for(const b of chunk)if(b<32||b>126){stop(400);return;}
      chunks.push(chunk);
    }
    function onEnd(){
      if(done)return;
      if(!open()){stop(503);return;}
      if(size!==Number(length)){stop(400);return;}
      const body=Buffer.concat(chunks,size).toString('ascii');
      if(!cleanup())return;
      try{
        const request=decodeRequest(body);
        if(!request){reply(res,400);return;}
        // Resolve on every request, after bounded body receipt. Never trust a
        // subject, owner, session handle or grant supplied in request JSON.
        const handle=typeof auth==='string'&&/^Bearer fixture-[a-f0-9]{64}$/.test(auth)
          ?resolveFixtureToken(auth.slice(7)):null;
        if(!open()){reply(res,503);return;}
        const result=wireServer.dispatch(handle,body);
        if(!open()){reply(res,503);return;}
        if(result?.status!==200||typeof result.body!=='string'||
          result.body.length>maxResponseBytes||!decodeResponse(request,result.body)){
          reply(res,503);return;
        }
        reply(res,200,result.body);
      }catch{reply(res,503);}
    }
    req.on('data',onData);req.once('end',onEnd);req.once('aborted',onAbort);
    res.once('close',onAbort);req.on('error',onAbort);res.on('error',onAbort);
    timer=setTimeout(()=>stop(408),bodyTimeoutMs);
  }
  return Object.freeze({handler});
}
module.exports=Object.freeze({createRestrictedLabGateway});
