'use strict';
// Node HTTPS request handler for a disposable loopback LAB only.
// Does not create a listener, load certificates, contact a provider,
// access Supabase, or enable real-money operations. No production deployment.
const {maxRequestBytes,maxResponseBytes}=require('../../financial-sandbox/identity-financial-wire-contract.draft.cjs');
const route='/v1/sandbox/identity/financial/read';
const loopback=v=>['127.0.0.1','::1','::ffff:127.0.0.1'].includes(v);
const fixtureToken=v=>typeof v==='string'&&/^Bearer fixture-[A-Za-z0-9_-]{1,120}$/.test(v);
function header(req,name){
  // Reject ambiguous duplicate headers instead of trusting Node's merged map.
  const values=[];
  for(let i=0;i<req.rawHeaders.length;i+=2){
    if(req.rawHeaders[i].toLowerCase()===name)values.push(req.rawHeaders[i+1]);
  }
  return values.length===1?values[0]:null;
}
function createSyntheticFinancialHttpsHandler({environment,expectedHost,wireServer,
  resolveFixtureToken,bodyTimeoutMs=3000,maxActive=4}={}){
  if(environment!=='synthetic'||typeof expectedHost!=='string'||
      !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*\.invalid$/.test(expectedHost)||
      expectedHost.length>253||typeof wireServer?.dispatch!=='function'||
      typeof resolveFixtureToken!=='function'||!Number.isSafeInteger(bodyTimeoutMs)||
      bodyTimeoutMs<1||bodyTimeoutMs>10000||!Number.isSafeInteger(maxActive)||
      maxActive<1||maxActive>8)throw Error('INVALID_SYNTHETIC_HANDLER');
  let active=0;
  function reply(res,status,body=null){
    if(res.destroyed||res.writableEnded)return;
    const raw=body===null?'':body;
    res.writeHead(status,{'content-type':'application/json','cache-control':'no-store',
      'content-length':String(Buffer.byteLength(raw,'utf8')),
      'x-content-type-options':'nosniff','connection':'close'});
    res.end(raw);
  }
  function handler(req,res){
    // The surrounding harness must bind its TLS server to loopback and
    // configure a trusted test certificate. These checks are defense in depth.
    if(req.socket?.encrypted!==true||!loopback(req.socket.localAddress)||
        !loopback(req.socket.remoteAddress)||req.httpVersion!=='1.1'){
      reply(res,403);return;
    }
    if(req.method!=='POST'||req.url!==route){reply(res,404);return;}
    if(!Array.isArray(req.rawHeaders)||req.rawHeaders.length>48||
        header(req,'host')!==expectedHost||
        header(req,'content-type')?.toLowerCase()!=='application/json'||
        header(req,'cache-control')?.toLowerCase()!=='no-store'||
        req.rawHeaders.some((v,i)=>i%2===0&&
          ['transfer-encoding','content-encoding','expect','cookie'].includes(v.toLowerCase()))){
      reply(res,400);return;
    }
    const length=header(req,'content-length');
    if(typeof length!=='string'||!/^[1-9][0-9]{0,3}$/.test(length)||
        Number(length)>maxRequestBytes){reply(res,413);return;}
    if(active>=maxActive){reply(res,503);return;}
    // Invalid credentials are represented by an absent handle and never
    // accepted as client-supplied identity. No token is returned or logged.
    const authorization=header(req,'authorization');
    active++;
    let done=false,size=0,chunks=[],timer;
    function cleanup(){
      if(done)return false;
      done=true;active--;clearTimeout(timer);
      req.removeListener('data',onData);req.removeListener('end',onEnd);
      req.removeListener('aborted',onAborted);res.removeListener('close',onAborted);
      chunks=[];
      return true;
    }
    function stop(status){if(cleanup())reply(res,status);}
    function onAborted(){cleanup();}
    function onData(chunk){
      if(done)return;
      if(!Buffer.isBuffer(chunk)||(size+=chunk.length)>Number(length)||
          size>maxRequestBytes){stop(413);return;}
      for(const b of chunk)if(b<32||b>126){stop(400);return;}
      chunks.push(chunk);
    }
    function onEnd(){
      if(done)return;
      if(size!==Number(length)){stop(400);return;}
      const body=Buffer.concat(chunks,size).toString('ascii');
      if(!cleanup())return;
      try{
        const handle=fixtureToken(authorization)?resolveFixtureToken(authorization.slice(7)):null;
        const result=wireServer.dispatch(handle,body);
        if(!result||![200,400,503].includes(result.status)){reply(res,503);return;}
        if(result.status!==200){reply(res,result.status);return;}
        if(typeof result.body!=='string'||result.body.length>maxResponseBytes||
            /[^\x20-\x7e]/.test(result.body)){reply(res,503);return;}
        reply(res,200,result.body);
      }catch{reply(res,503);}
    }
    // The deadline bounds total request-body time, not only idle periods.
    req.on('data',onData);req.once('end',onEnd);
    req.once('aborted',onAborted);res.once('close',onAborted);
    req.on('error',onAborted);res.on('error',onAborted);
    timer=setTimeout(()=>stop(408),bodyTimeoutMs);
  }
  return Object.freeze({handler});
}
module.exports=Object.freeze({createSyntheticFinancialHttpsHandler});
