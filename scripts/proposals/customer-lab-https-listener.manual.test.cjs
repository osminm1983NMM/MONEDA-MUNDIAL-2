'use strict';
// Differential TLS acceptance only; no DNS, external network, live token or database.
// Runner generates a short-lived synthetic certificate inside a disposable container.
const {test}=require('node:test'),a=require('node:assert/strict');
const https=require('node:https'),fs=require('node:fs'),path=require('node:path');
const {createServer}=require('./customer-lab-https-listener.manual.cjs');
const dir=process.env.MWD_SYNTHETIC_TLS_DIR;
if(typeof dir!=='string'||!dir.startsWith('/tmp/'))throw Error('SYNTHETIC_TLS_REQUIRED');
const tls={cert:fs.readFileSync(path.join(dir,'cert.pem')),key:fs.readFileSync(path.join(dir,'key.pem'))};
const host='gateway.example.net',origin='https://'+host,route='/v1/sandbox/customer/read';
const A='00000000-0000-4000-8000-000000000001';
const credential='e30.'+Buffer.from(JSON.stringify({iss:'https://tfamyuqqpenilnovqjpp.supabase.co/auth/v1',role:'authenticated',is_anonymous:false,sub:A})).toString('base64url')+'.synthetic';
const cfg={approvedOrigin:origin,enrolledActors:[A],environment:'sandbox',locale:'es',port:8443,publishableKey:'sb_publishable_synthetic_test_only',tlsCertPath:path.join(dir,'cert.pem'),tlsKeyPath:path.join(dir,'key.pem')};
const reply=v=>new Response(JSON.stringify(v),{headers:{'content-type':'application/json'}});
function fixture(configuration=cfg,certificates=tls){
 const calls=[];
 const fetchImpl=async(url,init)=>{
  a.equal(init.headers.authorization,'Bearer '+credential);
  a.equal(init.redirect,'error');a.equal(init.cache,'no-store');
  calls.push(url);
  if(url==='https://tfamyuqqpenilnovqjpp.supabase.co/rest/v1/rpc/mwd_lab_session_identity')return reply({environment:'sandbox',actor:A});
  if(url==='https://tfamyuqqpenilnovqjpp.supabase.co/rest/v1/rpc/mwd_lab_read_wallet_snapshot')return reply({kind:'immutable_wallet_snapshot',exportedAt:'2026-11-27T12:00:00.000Z',portfolio:{mode:'sandbox',assets:[{asset:'DIGITAL_TEST',availableMinor:'100',reservedMinor:'0',totalMinor:'100'},{asset:'COIN_TEST',availableMinor:'0',reservedMinor:'0',totalMinor:'0'}],pendingRedemptionUsdMinor:'0',conversions:[]}});
  a.fail('Unexpected upstream path');
 };
 return {...createServer({configuration,tls:certificates,fetchImpl}),calls};
}
async function start(t){
 const f=fixture();await new Promise((resolve,reject)=>{f.server.once('error',reject);f.server.listen(0,'127.0.0.1',resolve);});
 t.after(async()=>{f.server.closeAllConnections();await new Promise(resolve=>f.server.close(resolve));});
 a.equal(f.server.address().address,'127.0.0.1');
 const send=({method='POST',url=route,headers={},body='{"service":"wallet"}',servername=host,ca=tls.cert}={})=>new Promise((resolve,reject)=>{
  const request=https.request({hostname:'127.0.0.1',port:f.server.address().port,servername,ca,rejectUnauthorized:true,agent:false,path:url,method,headers:{host,'content-type':'application/json',authorization:'Bearer '+credential,'content-length':Buffer.byteLength(body),...headers}},response=>{
   const chunks=[];response.on('data',c=>chunks.push(c));response.on('error',reject);
   response.on('end',()=>resolve({status:response.statusCode,headers:response.headers,body:JSON.parse(Buffer.concat(chunks).toString())}));
  });
  request.setTimeout(5000,()=>request.destroy(Error('TEST_DEADLINE')));request.on('error',reject);request.end(body);
 });
 return {...f,send};
}
test('configuration and local TLS identity fail closed before listening',()=>{
 for(const change of [{environment:'production'},{approvedOrigin:'http://'+host},{approvedOrigin:'https://127.0.0.1'},{approvedOrigin:'https://tfamyuqqpenilnovqjpp.supabase.co'},{publishableKey:'sb_secret_synthetic'},{enrolledActors:[]},{enrolledActors:[A,A]},{tlsKeyPath:'relative.pem'}]){
  a.throws(()=>fixture({...cfg,...change}));
 }
 a.throws(()=>fixture({...cfg,approvedOrigin:'https://other.example.net'}),/INVALID_TLS_IDENTITY/);
 const mismatch=fs.readFileSync(path.join(dir,'other-key.pem'));
 a.throws(()=>fixture(cfg,{cert:tls.cert,key:mismatch}));
 const f=fixture();a.equal(f.server.listening,false);a.equal(f.calls.length,0);
});
test('Supabase root and alternate project origins rejected before TLS initialization',()=>{
 for(const approvedOrigin of ['https://supabase.co','https://supabase.com','https://other.supabase.co','https://other.supabase.com','https://gateway.example.net/','https://gateway.example.net:8443','https://gateway.example.net.','https://gateway.invalid','https://gateway.internal','https://gateway.local','https://[::1]']){
  a.throws(()=>fixture({...cfg,approvedOrigin}),/INVALID_GATEWAY_ORIGIN/);
 }
});
test('actual local TLS handshake and wallet read preserve read-only response',async t=>{
 const f=await start(t);const r=await f.send();
 a.equal(r.status,200);a.equal(r.headers['cache-control'],'no-store');
 a.equal(r.body.value.assets[0].availableMinor,'100');a.equal(r.body.snapshot.kind,'immutable_wallet_snapshot');
 a.equal(f.calls.length,2);a.ok(!JSON.stringify(r.body).includes(credential));
});
test('host, route, method, bearer and oversized body are rejected before upstream',async t=>{
 const f=await start(t);
 for(const [opts,status] of [
  [{headers:{host:'wrong.example.net'}},404],
  [{url:route+'?actor=x'},404],
  [{method:'GET',body:''},405],
  [{headers:{authorization:'invalid'}},401],
  [{headers:{cookie:'synthetic=1'}},400],
  [{body:' '.repeat(257)},413],
  [{body:'{"service":"transfer"}'},400]
 ]){
  let r;try{r=await f.send(opts);}catch(e){throw Error('Rejection case expected HTTP '+status+' failed: '+e.message);}
  a.equal(r.status,status);
  a.equal(r.headers['cache-control'],'no-store');a.equal(r.body.ok,false);
  if(status===405)a.equal(r.headers.allow,'POST');
  if(status===401)a.equal(r.headers['www-authenticate'],'Bearer');
 }
 a.equal(f.calls.length,0);
});
test('TLS rejects mismatched hostname and untrusted certificate without upstream',async t=>{
 const f=await start(t);
 await a.rejects(f.send({servername:'wrong.example.net'}));
 await a.rejects(f.send({ca:fs.readFileSync(path.join(dir,'other-cert.pem'))}));
 a.equal(f.calls.length,0);
});
