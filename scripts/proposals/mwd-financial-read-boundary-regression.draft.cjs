'use strict';
// DRAFT source-only regression. No listener, real credentials, DB, provider,
// financial write or application launch. Separate explicit approval required.
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const assert=require('node:assert/strict');
const ROOT=path.resolve(__dirname,'../..');
const AUTH='MWD_FINANCIAL_READ_BOUNDARY_REGRESSION_AUTHORIZED';
const MARKER='docs/authorizations/mwd-financial-read-boundary-regression-20261227.txt';
const PINS=Object.freeze({
  "financial-sandbox/order-status-contract.cjs": "442cdd4b9380301398589454ec6b9d6fdad2c6d6",
  "financial-sandbox/identity-financial-wire-contract.draft.cjs": "447198ae73e6c3a7038b1c709d0ddcaa428fab6b",
  "scripts/proposals/identity-financial-read.draft.cjs": "902d7bf8dd9135e3fe391a6fdca76a70641e53be",
  "scripts/proposals/identity-wallet-balance.draft.cjs": "202ba890c28981eff86b2cac289d45814e6f90a5",
  "scripts/proposals/identity-coin-conversion-read.draft.cjs": "d1d3776bd65c0a173ae157f40f37903dc5e7fe5e",
  "scripts/proposals/identity-remittance-fixture-store.draft.cjs": "3b47f647078a6b16b7d396597264f74a72e614d7"
});
const EXPECTED=48;
function demand(ok,message){if(!ok)throw Error(message);}
function pinned(rel,hash){
 const p=path.resolve(ROOT,rel);
 demand(p.startsWith(ROOT+path.sep)&&fs.lstatSync(p).isFile()&&fs.realpathSync(p)===p,'Unexpected source path: '+rel);
 const bytes=fs.readFileSync(p);
 demand(crypto.createHash('sha1').update(Buffer.from('blob '+bytes.length+'\0','ascii')).update(bytes).digest('hex')===hash,'Changed source: '+rel);
}
function authorize(args){
 demand(args.length===1&&args[0]===AUTH,'Separate owner approval required');
 demand(process.env.GITHUB_ACTIONS==='true'&&process.env.RUNNER_ENVIRONMENT==='github-hosted'&&process.getuid()!==0,'Disposable unprivileged hosted runner required');
 const f=path.join(ROOT,MARKER);
 demand(fs.lstatSync(f).isFile()&&fs.realpathSync(f)===f,'Exact approval marker required');
 demand(fs.readFileSync(f,'utf8')===[AUTH,'9ca9b6484d49b8b284c2e04e1a6adf625337c542',String(EXPECTED)].join('\n')+'\n','Wrong approval marker');
 for(const [rel,hash] of Object.entries(PINS))pinned(rel,hash);
}
function main(args){
 authorize(args);
 const {validOrderStatus}=require('../../financial-sandbox/order-status-contract.cjs');
 const wire=require('../../financial-sandbox/identity-financial-wire-contract.draft.cjs');
 const {createSyntheticFinancialRead}=require('./identity-financial-read.draft.cjs');
 const {createSyntheticRemittanceFixtureStore}=require('./identity-remittance-fixture-store.draft.cjs');
 const {createSyntheticWalletBalanceStore}=require('./identity-wallet-balance.draft.cjs');
 const {createSyntheticCoinConversionStore}=require('./identity-coin-conversion-read.draft.cjs');
 const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const order=id(11),root=id(1),wallet=id(12),coin=id(13),conversion=id(14),correlation=id(21);
 const base={ownerRoot:root,version:1,active:true};
 const remitStore=createSyntheticRemittanceFixtureStore({environment:'synthetic',rows:[{...base,orderId:order,status:'paid'}]}).fixtureStore;
 const walletStore=createSyntheticWalletBalanceStore({environment:'synthetic',rows:[{...base,walletId:wallet}]}).fixtureStore;
 const assetStore=createSyntheticCoinConversionStore({environment:'synthetic',coinRows:[{...base,coinId:coin}],conversionRows:[{...base,quoteId:conversion,direction:'coin_to_digital',state:'cancelled'}]}).fixtureStore;
 const ids={remittance:order,wallet,digital_coin:coin,conversion};
 const stores={remittance:remitStore,wallet:walletStore,digital_coin:assetStore,conversion:assetStore};
 const scope=kind=>({environment:'synthetic',source:'lab',kind,resourceId:'fixture:'+ids[kind]});
 const canonical=kind=>stores[kind].read(scope(kind));
 const orderValue=()=>JSON.parse(canonical('remittance')).value;
 const makeRequest=()=>({protocol:wire.protocol,requestId:correlation,query:{action:'READ_OWN_ORDER',orderId:order}});
 const response=()=>({protocol:wire.protocol,requestId:correlation,result:{ok:true,mode:'synthetic',kind:'remittance',value:orderValue()}});
 const addCases=[];
 const add=(name,fn)=>addCases.push([name,fn]);
 const statusNames=['funding_pending','funding_failed','funded','payout_pending','payout_failed','paid','refund_pending','refunded'];
 for(const status of statusNames)add('valid status '+status,()=>assert.equal(validOrderStatus({...orderValue(),status},order),true));
 const mutate=(change)=>{const v=orderValue();change(v);return v;};
 const hidden=v=>{Object.defineProperty(v,'status',{value:v.status,enumerable:false});return v;};
 let accessed=0;
 const getter=v=>{Object.defineProperty(v,'status',{get(){accessed++;return 'paid';},enumerable:true,configurable:true});return v;};
 for(const [name,make,expected] of [
  ['nil identifier',()=>({...orderValue(),orderId:'00000000-0000-0000-0000-000000000000'}),'00000000-0000-0000-0000-000000000000'],
  ['wrong identifier',orderValue,id(99)],
  ['identifier with newline',()=>({...orderValue(),orderId:order+'\n'}),order+'\n'],
  ['inconsistent total',()=>mutate(v=>v.source.totalMinor='1200'),order],
  ['zero principal',()=>mutate(v=>{v.source.principalMinor='0';v.source.totalMinor='100';}),order],
  ['zero destination',()=>mutate(v=>v.destination.amountMinor='0'),order],
  ['wrong currency',()=>mutate(v=>v.destination.currency='USD'),order],
  ['bad timestamp',()=>mutate(v=>v.acceptedAt='2000-02-30T00:00:00.000Z'),order],
  ['amount overflow',()=>mutate(v=>v.destination.amountMinor='9223372036854775808'),order],
  ['extra field',()=>({...orderValue(),hidden:'fixture'}),order],
  ['symbol field',()=>{const v=orderValue();v[Symbol('fixture')]=true;return v;},order],
  ['nonenumerable field',()=>hidden(orderValue()),order],
  ['nonplain prototype',()=>Object.assign(Object.create({synthetic:true}),orderValue()),order],
  ['accessor field',()=>getter(orderValue()),order]
 ])add('invalid status '+name,()=>{assert.equal(validOrderStatus(make(),expected),false);assert.equal(accessed,0);});
 add('canonical wire request',()=>assert.deepEqual(wire.decodeRequest(JSON.stringify(makeRequest())),makeRequest()));
 add('canonical wire response',()=>assert.deepEqual(wire.decodeResponse(makeRequest(),JSON.stringify(response())),response()));
 add('canonical denied response',()=>{const r={protocol:wire.protocol,requestId:correlation,result:{ok:false,code:'DENIED'}};assert.deepEqual(wire.decodeResponse(makeRequest(),JSON.stringify(r)),r);});
 add('wire duplicate key',()=>assert.equal(wire.decodeRequest(JSON.stringify(makeRequest()).replace('{','{"protocol":"'+wire.protocol+'",')),null));
 add('wire whitespace',()=>assert.equal(wire.decodeRequest(' '+JSON.stringify(makeRequest())),null));
 add('wire alternate escape',()=>assert.equal(wire.decodeRequest(JSON.stringify(makeRequest()).replace('READ_OWN_ORDER','\\u0052EAD_OWN_ORDER')),null));
 add('wire newline identifier',()=>assert.equal(wire.validRequest({...makeRequest(),requestId:correlation+'\n'}),false));
 add('wire mismatched response correlation',()=>assert.equal(wire.validResponse(makeRequest(),{...response(),requestId:id(99)}),false));
 add('wire hidden property',()=>{const r=makeRequest();Object.defineProperty(r,'query',{value:r.query,enumerable:false});assert.equal(wire.validRequest(r),false);});
 add('wire symbol property',()=>{const r=makeRequest();r[Symbol('x')]=1;assert.equal(wire.validRequest(r),false);});
 function binding(kind){return {actor:'fixture:actor',session:'fixture:session',root,actorAssociationVersion:1,peer:'fixture:peer',peerAssociationVersion:1,grantVersion:1,resourceVersion:1,grantExpiresAtMs:1000,source:'lab',kind,resourceId:'fixture:'+ids[kind]};}
 function read(kind='remittance',{raw,decision,second,maxBytes=2048}={}){
  let inspections=0,reads=0;
  const authorizer={inspectReadBinding(){inspections++;if(inspections===1&&decision===false||inspections===2&&second===false)return {allowed:false,code:'DENIED'};const b=typeof decision==='function'&&inspections===1?decision(binding(kind)):typeof second==='function'&&inspections===2?second(binding(kind)):binding(kind);return {allowed:true,code:'SYNTHETIC_READ_ONLY',binding:b};}};
  const fixtureStore={read(){reads++;return raw===undefined?canonical(kind):raw;}};
  const bridge=createSyntheticFinancialRead({authorizer,fixtureStore,maxBytes,readKind:kind});
  const result=bridge.read({context:Object.freeze({}),source:'lab',operation:'read',kind,resourceId:'fixture:'+ids[kind]});
  return {result,reads,inspections};
 }
 const denied=(r,code)=>assert.deepEqual(r.result,{ok:false,code});
 for(const kind of ['remittance','wallet','digital_coin','conversion'])add('canonical read '+kind,()=>{const r=read(kind);assert.equal(r.result.ok,true);assert.equal(r.result.mode,'synthetic');assert.equal(r.result.kind,kind);assert.equal(r.reads,1);assert.equal(r.inspections,2);assert.ok(Object.isFrozen(r.result.value));});
 add('deny before fixture read',()=>{const r=read('remittance',{decision:false});denied(r,'DENIED');assert.equal(r.reads,0);});
 add('deny after fixture read',()=>{const r=read('remittance',{second:false});denied(r,'DENIED');assert.equal(r.reads,1);});
 add('changed grant binding',()=>denied(read('remittance',{second:b=>({...b,grantVersion:2})}),'DENIED'));
 const alter=(key,value)=>{const e=JSON.parse(canonical('remittance'));e[key]=value;return JSON.stringify(e);};
 for(const [name,raw] of [
  ['wrong owner',alter('ownerRoot',id(99))],
  ['wrong resource version',alter('resourceVersion',2)],
  ['wrong resource id',alter('resourceId','fixture:'+id(99))],
  ['duplicate envelope key',canonical('remittance').replace('{','{"environment":"synthetic",')],
  ['noncanonical whitespace',' '+canonical('remittance')],
  ['alternate escaped text',canonical('remittance').replace('synthetic','\\u0073ynthetic')],
  ['non-ASCII envelope',canonical('remittance').replace('synthetic','synthétic')]
 ])add('reject envelope '+name,()=>denied(read('remittance',{raw}),'UNAVAILABLE'));
 add('oversized envelope',()=>denied(read('remittance',{maxBytes:10}),'UNAVAILABLE'));
 add('nonenumerable binding',()=>{const r=read('remittance',{decision:b=>{Object.defineProperty(b,'root',{value:b.root,enumerable:false});return b;}});denied(r,'DENIED');assert.equal(r.reads,0);});
 demand(addCases.length===EXPECTED&&new Set(addCases.map(([name])=>name)).size===EXPECTED,'Case manifest mismatch');
 let n=0;
 for(const [name,fn] of addCases){fn();n++;console.log('PASS '+String(n).padStart(2,'0')+': '+name);}
 console.log('MWD_FINANCIAL_READ_BOUNDARY_REGRESSION_OK: '+n+'/'+EXPECTED+' synthetic checks');
}
if(require.main===module){try{main(process.argv.slice(2));}catch(e){console.error('MWD_FINANCIAL_READ_BOUNDARY_REGRESSION_NOT_ACCEPTED:',e.message);process.exitCode=1;}}
