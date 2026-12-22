'use strict';
// Manual isolated validation only. No sockets, credentials or external services.
// Execute only after explicit authorization: node --test <this file>.
const test=require('node:test');
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {createRestrictedLabGateway}=require('./identity-financial-restricted-gateway.draft.cjs');
const {createSyntheticFinancialWireServer}=require('./identity-financial-wire-server.draft.cjs');
const {resolveLabOrigin}=require('../../lab-connected/connection-gate.cjs');
const origin='https://lab.fixture.example.org',host='lab.fixture.example.org';
const local='192.168.200.10',peer='192.168.200.11';
const token='fixture-'+'a'.repeat(64),handle=Object.freeze({});
const request={protocol:'financial-lab-read-v1',requestId:'10000000-0000-4000-8000-000000000001',query:{action:'READ_BALANCE'}};
const body=JSON.stringify(request);
const route='/v1/sandbox/identity/financial/read';
function fixture(overrides={}){
  let reads=0,resolutions=0;
  const wireServer=createSyntheticFinancialWireServer({environment:'synthetic',runtime:{read(h){
    reads++;assert.equal(h,handle);
    return {ok:true,mode:'synthetic',kind:'wallet',value:{mode:'sandbox',asset:'DIGITAL_TEST',availableMinor:'7',reservedMinor:'3',totalMinor:'10'}};
  }}});
  const config={environment:'synthetic',enabled:true,approvedOrigin:origin,localAddress:local,allowedPeers:[peer],
    wireServer,isOpen:()=>true,resolveFixtureToken:t=>{resolutions++;return t===token?handle:null;},...overrides};
  const {handler}=createRestrictedLabGateway(config);
  function exchange({payload=body,method='POST',url=route,socket={},headers={},extra=[],finish=true}={}){
    const req=new EventEmitter(),res=new EventEmitter();
    req.method=method;req.url=url;req.httpVersion='1.1';
    req.socket={encrypted:true,getProtocol:()=> 'TLSv1.3',servername:host,localAddress:local,remoteAddress:peer,...socket};
    const h={host,'content-type':'application/json','cache-control':'no-store',accept:'application/json',
      'accept-encoding':'identity','content-length':String(Buffer.byteLength(payload)),authorization:'Bearer '+token,...headers};
    req.rawHeaders=[...Object.entries(h).flat(),...extra];
    let status,raw,outputHeaders;
    res.writeHead=(s,h)=>{status=s;outputHeaders=h;};
    res.end=v=>{raw=v;res.writableEnded=true;};
    handler(req,res);
    if(finish&&!res.writableEnded){req.emit('data',Buffer.from(payload));req.emit('end');}
    return {req,res,get status(){return status;},get raw(){return raw;},get headers(){return outputHeaders;}};
  }
  return {exchange,counts:()=>({reads,resolutions})};
}
test('mobile config remains closed even if enabled is flipped',()=>{
  assert.equal(resolveLabOrigin({enabled:false,origin:null}),null);
  assert.equal(resolveLabOrigin({enabled:true,origin}),null);
});
test('gateway rejects disabled or invalid destination configuration',()=>{
  assert.throws(()=>fixture({enabled:false}),/LAB_GATEWAY_DISABLED/);
  assert.throws(()=>fixture({approvedOrigin:'https://lab.supabase.co'}),/LAB_GATEWAY_DISABLED/);
  assert.throws(()=>fixture({localAddress:'0.0.0.0'}),/LAB_GATEWAY_DISABLED/);
});
test('authorized synthetic read preserves request ID and disables caching',()=>{
  const f=fixture(),r=f.exchange();
  assert.equal(r.status,200);assert.equal(r.headers['cache-control'],'no-store');
  const parsed=JSON.parse(r.raw);assert.equal(parsed.requestId,request.requestId);
  assert.equal(parsed.result.value.totalMinor,'10');assert.deepEqual(f.counts(),{reads:1,resolutions:1});
});
test('invalid or unrecognized token never accesses financial runtime',()=>{
  const f=fixture();
  for(const authorization of ['Bearer wrong','Bearer fixture-'+'b'.repeat(64)]){
    const r=f.exchange({headers:{authorization}});assert.equal(r.status,200);
    assert.deepEqual(JSON.parse(r.raw).result,{ok:false,code:'DENIED'});
  }
  assert.equal(f.counts().reads,0);
});
test('wrong TLS, SNI or peer denied before dispatch',()=>{
  const f=fixture();
  for(const socket of [{encrypted:false},{getProtocol:()=> 'TLSv1.1'},{servername:'other.example.org'},{remoteAddress:'192.168.200.12'}])
    assert.equal(f.exchange({socket}).status,403);
  assert.deepEqual(f.counts(),{reads:0,resolutions:0});
});
test('mutation routes, duplicate headers and forwarded identity denied',()=>{
  const f=fixture();
  assert.equal(f.exchange({method:'GET'}).status,404);
  assert.equal(f.exchange({url:'/transfer'}).status,404);
  assert.equal(f.exchange({extra:['Host',host]}).status,400);
  assert.equal(f.exchange({extra:['X-Forwarded-For',peer]}).status,400);
  assert.equal(f.counts().reads,0);
});
test('oversized body and non-read wire action rejected before auth',()=>{
  const f=fixture();
  assert.equal(f.exchange({payload:'x'.repeat(1025)}).status,413);
  assert.equal(f.exchange({payload:JSON.stringify({...request,query:{action:'TRANSFER'}})}).status,400);
  assert.deepEqual(f.counts(),{reads:0,resolutions:0});
});
test('concurrency slot is released after aborted request',()=>{
  const f=fixture({maxActive:1});
  const pending=f.exchange({finish:false});
  try{assert.equal(f.exchange().status,503);}
  finally{pending.req.emit('aborted');}
  assert.equal(f.exchange().status,200);
});
test('malformed server response cannot reach client',()=>{
  const f=fixture({wireServer:{dispatch:()=>({status:200,body:'{"bad":true}'})}});
  assert.equal(f.exchange().status,503);
});

test('closing after headers prevents financial dispatch of pending body',()=>{
  let open=true;
  const f=fixture({isOpen:()=>open});
  const pending=f.exchange({finish:false});
  try{
    open=false;
    pending.req.emit('data',Buffer.from(body));pending.req.emit('end');
    assert.equal(pending.status,503);
    assert.equal(f.exchange().status,503);
    assert.deepEqual(f.counts(),{reads:0,resolutions:0});
  }finally{pending.req.emit('aborted');}
});
test('lifecycle failure denies requests before authentication',()=>{
  const f=fixture({isOpen:()=>{throw Error('closed');}});
  assert.equal(f.exchange().status,503);
  assert.deepEqual(f.counts(),{reads:0,resolutions:0});
});

test('public or non-RFC1918 server and peer addresses are rejected',()=>{
  for(const address of ['8.8.8.8','100.64.1.1','127.0.0.1','169.254.1.1','172.15.1.1','172.32.1.1','::1','::ffff:192.168.200.10','192.168.001.1']){
    assert.throws(()=>fixture({localAddress:address}),/LAB_GATEWAY_DISABLED/);
    assert.throws(()=>fixture({allowedPeers:[address]}),/LAB_GATEWAY_DISABLED/);
  }
});
test('duplicate peers or a peer equal to server address are rejected',()=>{
  assert.throws(()=>fixture({allowedPeers:[peer,peer]}),/LAB_GATEWAY_DISABLED/);
  assert.throws(()=>fixture({allowedPeers:[local]}),/LAB_GATEWAY_DISABLED/);
});
test('canonical private IPv4 endpoints are admitted only in reviewed config',()=>{
  for(const [localAddress,remoteAddress] of [['10.0.0.1','10.0.0.2'],['172.16.0.1','172.31.0.2'],['192.168.1.1','192.168.1.2']]){
    const f=fixture({localAddress,allowedPeers:[remoteAddress]});
    assert.equal(f.exchange({socket:{localAddress,remoteAddress}}).status,200);
    assert.equal(f.exchange({socket:{localAddress,remoteAddress:'8.8.8.8'}}).status,403);
    assert.deepEqual(f.counts(),{reads:1,resolutions:1});
  }
});

const {validOrderStatus}=require('../../financial-sandbox/order-status-contract.cjs');
const {validResponse}=require('../../financial-sandbox/identity-financial-wire-contract.draft.cjs');
const orderId='10000000-0000-4000-8000-000000000002';
function orderFixture(){
  return {mode:'sandbox',orderId,status:'funded',
    source:{currency:'USD',principalMinor:'100',feeMinor:'5',totalMinor:'105'},
    destination:{currency:'HNL',amountMinor:'2500'},acceptedAt:'2026-12-22T12:00:00.000Z'};
}
test('remittance status accepts exact synthetic account record and integer reconciliation',()=>{
  assert.equal(validOrderStatus(orderFixture(),orderId),true);
  const q={...request,query:{action:'READ_OWN_ORDER',orderId}};
  const r={protocol:request.protocol,requestId:request.requestId,
    result:{ok:true,mode:'synthetic',kind:'remittance',value:orderFixture()}};
  assert.equal(validResponse(q,r),true);
  r.result.value.orderId='10000000-0000-4000-8000-000000000003';
  assert.equal(validResponse(q,r),false);
});
test('remittance rejects getters without executing them',()=>{
  let accessed=0;
  const value=orderFixture();
  Object.defineProperty(value.source,'principalMinor',{enumerable:true,get(){accessed++;return '100';}});
  assert.equal(validOrderStatus(value,orderId),false);
  assert.equal(accessed,0);
});
test('remittance rejects inherited, hidden and symbol fields',()=>{
  for(const mutate of [
    v=>Object.setPrototypeOf(v.source,{extra:true}),
    v=>Object.defineProperty(v.destination,'hidden',{value:true}),
    v=>{v.source[Symbol('extra')]=true;},
    v=>Object.defineProperty(v,'status',{enumerable:false})
  ]){
    const value=orderFixture();mutate(value);
    assert.equal(validOrderStatus(value,orderId),false);
  }
});
test('remittance rejects arithmetic mismatch, overflow and noncanonical values',()=>{
  for(const mutate of [
    v=>{v.source.totalMinor='104';},
    v=>{v.source.principalMinor='9223372036854775808';},
    v=>{v.destination.amountMinor='02500';},
    v=>{v.destination.amountMinor='0';},
    v=>{v.acceptedAt='2026-02-30T12:00:00.000Z';},
    v=>{v.status='unknown';}
  ]){
    const value=orderFixture();mutate(value);
    assert.equal(validOrderStatus(value,orderId),false);
  }
});
test('remittance rejects malformed records and invalid IDs without throwing',()=>{
  const revoked=Proxy.revocable({},{});revoked.revoke();
  for(const value of [null,[],revoked.proxy])assert.equal(validOrderStatus(value,orderId),false);
  assert.equal(validOrderStatus({...orderFixture(),orderId:''},''),false);
});
