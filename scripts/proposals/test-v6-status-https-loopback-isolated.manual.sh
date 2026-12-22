#!/usr/bin/env bash
# Manual-only: real TLS loopback, actual status client/service, synthetic sessions.
# Never connect to a hosted project or use credentials. No financial mutations.
set -euo pipefail
if [[ $# != 2 || "$1" != MWD_V6_HTTPS_FIXTURE_AUTHORIZED || ! "$2" =~ ^sha256:[0-9a-f]{64}$ ]]; then
  echo 'Explicit HTTPS fixture authorization and local Node image ID required.' >&2; exit 64
fi
image="$2"
test "$(docker image inspect --format '{{.Id}}' "$image")" = "$image"
cd "$(git rev-parse --show-toplevel)"
stage="$(mktemp -d)"
trap 'rm -rf -- "$stage"' EXIT
chmod 755 "$stage"
mkdir -p "$stage/financial-sandbox" "$stage/financial-hosted"
while read -r sha name; do
  git cat-file blob "$sha" > "$stage/$name"
  test "$(git hash-object "$stage/$name")" = "$sha"
done <<'MANIFEST'
4ac372e73fe7d0d022aa7bfcdcd202b870d040f9 financial-sandbox/order-status-client.cjs
266efdbb0fe9f7adc4c1de4dcbbe8f9c5e4d0cf7 financial-sandbox/order-status-contract.cjs
f12f0c5c4e9452dfb1ab8207d5be1f305cbe2841 financial-sandbox/order-status-http.cjs
0f2ab81a63e67532ca6783fb57cb9f6dba883bc9 financial-sandbox/order-status-loopback.cjs
af4e2073373e1bcfa3a1882759f5799c86e01bc6 financial-sandbox/order-status-route.cjs
a6add646a2b2d4fe0ea8e1c896d439fbc083d37d financial-sandbox/order-status-service.cjs
f57f9cd51719a1d625ff2a69db8c65b663cab455 financial-hosted/verify-https.cjs
MANIFEST
chmod -R a+rX "$stage"
docker run --rm -i --pull=never --network none --read-only --cap-drop ALL \
  --security-opt no-new-privileges --pids-limit 128 --memory 512m --cpus 1 \
  --user node --tmpfs /tmp:rw,nosuid,nodev,size=64m,mode=1777 \
  --mount "type=bind,source=$stage,target=/fixture,readonly" \
  --entrypoint /bin/bash "$image" -s <<'ISOLATED'
set -euo pipefail
unset NODE_TLS_REJECT_UNAUTHORIZED NODE_EXTRA_CA_CERTS NODE_OPTIONS HTTP_PROXY HTTPS_PROXY ALL_PROXY
node --version | grep -E '^v22\.'
command -v openssl >/dev/null
umask 077
work="$(mktemp -d)"
trap 'rm -rf -- "$work"' EXIT
cp -R /fixture/financial-sandbox /fixture/financial-hosted "$work/"
cd "$work"
# A temporary self-signed certificate trusted exclusively by the lab client.
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -sha256 \
  -subj '/CN=127.0.0.1' -addext 'subjectAltName=IP:127.0.0.1' \
  -addext 'extendedKeyUsage=serverAuth' -keyout key.pem -out cert.pem 2>/dev/null
node <<'NODE'
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const https=require('node:https');
const {checkServerIdentity}=require('node:tls');
const {randomBytes}=require('node:crypto');
const {createOrderStatusService}=require('./financial-sandbox/order-status-service.cjs');
const {createOrderStatusClient}=require('./financial-sandbox/order-status-client.cjs');
const {route}=require('./financial-sandbox/order-status-route.cjs');
const {runProof}=require('./financial-hosted/verify-https.cjs');
// Preserve existing loopback HTTP boundary; add TLS only in a temporary copy.
// Require exactly one match for every change. No application or repo source changed.
let source=fs.readFileSync('financial-sandbox/order-status-loopback.cjs','utf8');
function replaceExact(old,replacement){
 assert.equal(source.split(old).length,2,'TLS adapter anchor mismatch');
 source=source.replace(old,replacement);
}
replaceExact("const http=require('node:http');","const https=require('node:https');");
replaceExact("const origin='http://127.0.0.1';","const origin='https://127.0.0.1';");
replaceExact("environment,service,bodyTimeoutMs=5000","environment,service,tls,bodyTimeoutMs=5000");
replaceExact("const server=http.createServer({maxHeaderSize:12288","const server=https.createServer({key:tls.key,cert:tls.cert,minVersion:'TLSv1.2',maxHeaderSize:12288");
replaceExact("('http://'+authority)","('https://'+authority)");
fs.writeFileSync('financial-sandbox/order-status-tls-fixture.cjs',source);
const {createOrderStatusLoopback}=require('./financial-sandbox/order-status-tls-fixture.cjs');
const cert=fs.readFileSync('cert.pem'),key=fs.readFileSync('key.pem');
const fixtures=[
 {order:'00000000-0000-4000-8000-000000000001',total:'10150',actor:'fixture-a',principal:'10000',fee:'150'},
 {order:'00000000-0000-4000-8000-000000000002',total:'20250',actor:'fixture-b',principal:'20000',fee:'250'}
];
const sessions=new Map(),queries=[];
const service=createOrderStatusService({environment:'sandbox',
 verifySession:async token=>sessions.has(token)?{environment:'sandbox',actor:sessions.get(token)}:null,
 query:async(_sql,[actor,id])=>{
  queries.push([actor,id]);
  const f=fixtures.find(x=>x.actor===actor&&x.order===id);
  return {rows:f?[{order_id:id,status:'funding_pending',principal_minor:f.principal,fee_minor:f.fee,total_minor:f.total,source_currency:'USD',payout_minor:'250000',payout_currency:'HNL',accepted_at:'2026-11-26T15:00:00.000Z'}]:[]};
 }
});
const listener=createOrderStatusLoopback({environment:'sandbox',service,tls:{cert,key}});
let base;
function wire(url,opts={},ca=cert){
 assert.equal(url,base+route,'Only the ephemeral loopback endpoint is permitted');
 return new Promise((resolve,reject)=>{
  // Verify the certificate against the fixed URL IP, not the intentionally malformed HTTP Host header.
  const req=https.request(url,{method:opts.method||'POST',headers:opts.headers,ca,rejectUnauthorized:true,checkServerIdentity:(_name,peer)=>checkServerIdentity(new URL(url).hostname,peer),minVersion:'TLSv1.2',signal:opts.signal,agent:false,timeout:3000},res=>{
   const chunks=[];let size=0;
   res.on('data',c=>{size+=c.length;if(size>8192){res.destroy(Error('RESPONSE_TOO_LARGE'));return;}chunks.push(c);});
   res.on('error',reject);
   res.on('end',()=>resolve(new Response(Buffer.concat(chunks),{status:res.statusCode,headers:res.headers})));
  });
  req.on('timeout',()=>req.destroy(Error('DEADLINE')));
  req.on('error',reject);req.end(opts.body);
 });
}
const opts=(order,token,extra={})=>({method:'POST',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{}),...extra},body:JSON.stringify({orderId:order})});
function pass(label){console.log('PASS: '+label);}
(async()=>{
 try{
  base=await listener.start();
  assert.match(base,/^https:\/\/127\.0\.0\.1:\d+$/);pass('TLS listener bound exclusively to loopback');
  await assert.rejects(wire(base+route,opts(fixtures[0].order),[]));
  assert.equal(queries.length,0);pass('untrusted certificate rejected before service');
  const anonymous=await wire(base+route,opts(fixtures[0].order));assert.equal(anonymous.status,401);
  assert.equal(queries.length,0);pass('anonymous request denied over verified TLS');
  const client=createOrderStatusClient({environment:'sandbox',sandboxOrigin:base,fetchImpl:(url,o)=>wire(url,o),timeoutMs:4000});
  assert.deepEqual(await client.read({sessionToken:'unknown-token',orderId:fixtures[0].order}),{ok:false,code:'AUTH_REQUIRED'});
  assert.equal(queries.length,0);pass('unknown synthetic session denied before query');
  const token=randomBytes(32).toString('hex');sessions.set(token,fixtures[0].actor);
  assert.equal((await wire(base+route,opts(fixtures[0].order,token,{origin:'https://untrusted.invalid'}))).status,403);
  assert.equal((await wire(base+route,opts(fixtures[0].order,token,{host:'untrusted.invalid'}))).status,400);
  assert.equal(queries.length,0);sessions.delete(token);pass('foreign origin and authority denied');
  const result=await runProof({fixtures,anonRead:async order=>(await wire(base+route,opts(order))).status===401,
   signIn:async f=>{const token=randomBytes(32).toString('hex');sessions.set(token,f.actor);return {token,userId:f.actor,anonymous:false};},
   signOut:async s=>{sessions.delete(s.token);},
   read:(token,order)=>client.read({sessionToken:token,orderId:order})
  });
  assert.match(result,/^PASS:/);
  assert.equal(sessions.size,0);pass('two owners, both cross-account denials and both revocations over TLS');
  assert.deepEqual(queries,[[fixtures[0].actor,fixtures[0].order],[fixtures[0].actor,fixtures[1].order],[fixtures[1].actor,fixtures[1].order],[fixtures[1].actor,fixtures[0].order]]);
  pass('only four authorized-identity query attempts; no query after revocation');
  assert.throws(()=>createOrderStatusClient({environment:'sandbox',sandboxOrigin:base.replace('https:','http:')}),/INVALID_ORIGIN/);
  pass('client refuses plaintext HTTP');
  console.log('SUMMARY: 8 isolated HTTPS assertions; synthetic sessions and read-only fixture adapter.');
 }finally{await listener.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
NODE
ISOLATED
