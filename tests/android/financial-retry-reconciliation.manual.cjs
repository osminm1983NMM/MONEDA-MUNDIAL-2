'use strict';
// Manual isolated regression for the exact DEMO handler; no network or device.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../../App.js'),'utf8');
const helpers=source.slice(source.indexOf('function isDefinitiveRpcRejection('),source.indexOf('function amountToCents('));
const handler=source.slice(source.indexOf('  async function executeOperation('),source.indexOf('  function prepareOperation('));
assert.ok(helpers.includes('function mayClearRejectedOperation')&&handler.includes('const hadPreviousReference'));
const A='f1a00000-0000-4000-8000-000000000001';
const ID='20000000-0000-4000-8000-000000000001';
function setup(type,{previous=true,error={code:'22023',message:'Saldo ficticio disponible insuficiente'},status=400,replaceBeforeSave=false,replaceBeforeClear=false,confirmed=false}={}){
 const code=type==='transfer'?'MWD-0123456789ABCDEF':'';
 const pending={userId:A,type,cents:100,code,id:ID,createdAt:'2026-12-16T00:00:00Z'};
 const key='synthetic-pending',store=new Map(previous?[[key,JSON.stringify(pending)]]:[]);
 const calls=[],removed=[],notices=[],recovery=[];
 const replacement=JSON.stringify({...pending,id:'20000000-0000-4000-8000-000000000002'});
 const noop=()=>{};
 const bindings={userId:A,busyRef:{current:false},recoveryActorRef:{current:null},isCurrentUser:id=>id===A,
 setBusy:noop,pendingOperationStorageKey:()=>key,pendingRef:{current:null},setPendingOperation:noop,
 AsyncStorage:{getItem:async k=>store.get(k)??null,
 compareAndSet:async(k,expected,v,active)=>{
  if(replaceBeforeSave)store.set(k,replacement);
  if(!active()||(store.get(k)??null)!==expected)return false;
  store.set(k,v);return true;
 },compareAndRemove:async(k,expected,active)=>{
  if(replaceBeforeClear)store.set(k,replacement);
  if(!active()||(store.get(k)??null)!==expected)return false;
  removed.push(k);store.delete(k);return true;
 }},
 parsePendingOperation:JSON.parse,canStartVerifiedWalletOperation:()=>true,verifiedWalletRef:{current:{}},
 uniqueRequestId:()=>ID,refreshAccountVersionRef:{current:0},setSyncing:noop,setWallet:noop,
 supabase:{rpc:async(name,args)=>{calls.push({name,args});return name==='mwd_operation_status_demo'?
 (confirmed?{data:{status:'processed',kind:type,amountCents:100,recipientCode:code}}:{data:{status:'unconfirmed'}}):{error,status};}},
 setAmount:noop,setRecipientCode:noop,setScreen:noop,refreshAccount:async()=>true,
 message:(...v)=>notices.push(v),setPendingOperationRecoveryError:v=>recovery.push(v)};
 const execute=new Function(...Object.keys(bindings),helpers+'\n'+handler+'\nreturn executeOperation;')(...Object.values(bindings));
 return {run:()=>execute(type,100,code),store,calls,removed,notices,pending,key,replacement,recovery};
}
for(const type of ['transfer','contribution']){
 test(type+' retry preserves original reference after rejection',async()=>{
  const h=setup(type);await h.run();
  assert.equal(h.calls.length,2);
  assert.equal(h.calls[1].args.p_request_id,ID);
  assert.deepEqual(JSON.parse(h.store.get(h.key)),h.pending);
  assert.equal(h.removed.length,0);
 });
 test(type+' first definitive business rejection can clear reference',async()=>{
  const h=setup(type,{previous:false});await h.run();
  assert.equal(h.calls.length,1);assert.equal(h.store.has(h.key),false);
  assert.equal(h.removed.length,1);
 });
}
test('first authorization rejection remains pending',async()=>{
 const h=setup('transfer',{previous:false,error:{code:'42501',message:'Debes iniciar sesion'}});
 await h.run();assert.equal(h.store.has(h.key),true);assert.equal(h.removed.length,0);
});
test('idempotency conflict remains pending even on first attempt',async()=>{
 const h=setup('transfer',{previous:false,error:{code:'22023',message:'Identificador ya usado para otra operacion'}});
 await h.run();assert.equal(h.store.has(h.key),true);assert.equal(h.removed.length,0);
});

test('concurrent reference before save blocks financial RPC',async()=>{
 const h=setup('transfer',{previous:false,replaceBeforeSave:true});
 await h.run();assert.equal(h.calls.length,0);
 assert.equal(h.store.get(h.key),h.replacement);assert.ok(h.recovery.length);
});
test('replacement after confirmed status is not deleted',async()=>{
 const h=setup('transfer',{confirmed:true,replaceBeforeClear:true});
 await h.run();assert.equal(h.calls.length,1);
 assert.equal(h.store.get(h.key),h.replacement);assert.equal(h.removed.length,0);
 assert.ok(h.recovery.length);
});
test('replacement after business rejection is not deleted',async()=>{
 const h=setup('contribution',{previous:false,replaceBeforeClear:true});
 await h.run();assert.equal(h.calls.length,1);
 assert.equal(h.store.get(h.key),h.replacement);assert.equal(h.removed.length,0);
 assert.ok(h.recovery.length);
});
