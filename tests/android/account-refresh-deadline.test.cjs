'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs');
const {createQuoteReader}=require('../../remittance-quote');
const {availableWalletCents}=require('../../wallet-availability');
const source=fs.readFileSync('App.js','utf8');
const start=source.indexOf('  async function refreshAccount('),end=source.indexOf('  async function authenticate(',start);
a.ok(start>=0&&end>start);
function fixture({receiptEnabled=false,receiptRead=()=>{throw Error('Unexpected receipt read');}}={}){
 const calls=[],updates=[],notices=[],messages=[],sync=[],version={current:0},current={current:'A'};
 const supabase={from(table){
  const q={select(){return q;},eq(){return q;},or(){return q;},order(){return q;},limit(){return q;},single(){return q;},maybeSingle(){return q;},abortSignal(signal){q.signal=signal;return q;},then(resolve,reject){return new Promise((ok,no)=>calls.push({table,signal:q.signal,resolve:ok,reject:no})).then(resolve,reject);}};
  return q;
 }};
 const read=createQuoteReader(1);
 const verified={current:{user_id:'A',balance_cents:100,reserved_cents:20}},auth={current:'A'};
 const values={DEMO_RECEIPT_HISTORY_ENABLED:receiptEnabled,receiptHistoryReaderRef:{current:receiptRead},userId:'A',isCurrentUser:id=>id===current.current&&id===auth.current,currentUserRef:current,
  recoveryActorRef:{current:null},verifiedWalletRef:verified,refreshAccountVersionRef:version,availableWalletCents,
  setSyncing:v=>sync.push(v),setSyncNotice:v=>notices.push(v),supabase,
  setWallet:v=>updates.push(['wallet',v]),setOperations:v=>updates.push(['operations',v]),setAdminRole:v=>updates.push(['role',v]),
  accountPrivacyRef:{current:{blocked:false}},setAccountPrivacyBlocked:()=>{},confirmationRef:{current:null},swapQuoteRef:{current:null},setSwapWallet:()=>{},setSwapQuote:()=>{},setPickupOrders:()=>{},setPickupResult:()=>{},setScreen:()=>{},
  message:(...v)=>messages.push(v),syncErrorMessage:e=>e?.message,readAccountWithDeadline:fn=>read(fn,25)};
 const refresh=new Function(...Object.keys(values),source.slice(start,end)+'return refreshAccount;')(...Object.values(values));
 const complete=(offset,w={user_id:'A',balance_cents:100,reserved_cents:20})=>{calls[offset].resolve({data:w});calls[offset+1].resolve({data:[]});calls[offset+2].resolve({data:null});};
 return {refresh,calls,updates,notices,messages,sync,version,current,auth,verified,complete};
}
test('wallet read times out even when transport ignores abort, and permits recovery after settlement',{timeout:2000},async()=>{
 const f=fixture();
 a.equal(await f.refresh(),false);a.equal(f.calls.length,3);a.ok(f.calls.every(x=>x.signal.aborted));
 a.equal(f.sync.at(-1),false);a.equal(f.verified.current,null);a.deepEqual(f.updates,[['wallet',null],['operations',[]],['role',null]]);
 a.equal(await f.refresh(),false);a.equal(f.calls.length,3);
 f.complete(0);await new Promise(resolve=>setImmediate(resolve));
 const next=f.refresh();await new Promise(resolve=>setImmediate(resolve));f.complete(3);
 a.equal(await next,true);a.deepEqual(f.verified.current,{user_id:'A',balance_cents:100,reserved_cents:20});a.deepEqual(f.updates.slice(-3),[['wallet',f.verified.current],['operations',[]],['role',null]]);a.equal(f.sync.at(-1),false);
});
test('wallet read rejection does not release capacity while sibling reads remain pending',{timeout:2000},async()=>{
 const f=fixture(),p=f.refresh();await new Promise(resolve=>setImmediate(resolve));
 f.calls[0].reject(Error('network'));a.equal(await p,false);
 a.equal(await f.refresh(),false);a.equal(f.calls.length,3);
 f.calls[1].resolve({data:[]});f.calls[2].resolve({data:null});
 await new Promise(resolve=>setImmediate(resolve));
 a.equal(f.verified.current,null);a.deepEqual(f.updates.slice(-3),[['wallet',null],['operations',[]],['role',null]]);
});
test('superseded wallet response cannot update a different account',{timeout:2000},async()=>{
 const f=fixture(),p=f.refresh();await new Promise(resolve=>setImmediate(resolve));
 f.current.current='B';f.version.current++;f.complete(0);
 a.equal(await p,undefined);a.equal(f.updates.length,0);
});

test('wallet from another actor or missing reserves is never verified',{timeout:2000},async()=>{
 for(const wallet of [{user_id:'B',balance_cents:100,reserved_cents:20},{user_id:'A',balance_cents:100}]){
  const f=fixture(),p=f.refresh();await new Promise(resolve=>setImmediate(resolve));f.complete(0,wallet);
  a.equal(await p,false);a.equal(f.verified.current,null);a.deepEqual(f.updates.slice(-3),[['wallet',null],['operations',[]],['role',null]]);
 }
});
test('auth event invalidates a wallet read even before the next render',{timeout:2000},async()=>{
 const f=fixture(),p=f.refresh();await new Promise(resolve=>setImmediate(resolve));f.auth.current='B';f.complete(0);
 a.equal(await p,undefined);a.equal(f.verified.current,null);a.equal(f.updates.length,0);
});

test('failed refresh clears a previously verified history and owner role without presenting zero balance',{timeout:2000},async()=>{
 const f=fixture(),first=f.refresh();await new Promise(resolve=>setImmediate(resolve));
 f.calls[0].resolve({data:{user_id:'A',balance_cents:100,reserved_cents:20}});
 f.calls[1].resolve({data:[{id:'previous-operation',source_user_id:'A'}]});f.calls[2].resolve({data:{user_id:'A',role:'owner'}});
 a.equal(await first,true);a.deepEqual(f.updates.slice(-2),[['operations',[{id:'previous-operation',source_user_id:'A'}]],['role','owner']]);
 const second=f.refresh();await new Promise(resolve=>setImmediate(resolve));
 f.calls[3].resolve({data:null,error:{code:'PGRST116',message:'No rows'}});f.calls[4].resolve({data:[]});f.calls[5].resolve({data:null});
 a.equal(await second,false);a.equal(f.verified.current,null);a.deepEqual(f.updates.slice(-3),[['wallet',null],['operations',[]],['role',null]]);
 const third=f.refresh();await new Promise(resolve=>setImmediate(resolve));f.complete(6);
 a.equal(await third,true);a.equal(f.verified.current.balance_cents,100);
});
test('a rejected old snapshot does not clear another account state',{timeout:2000},async()=>{
 const f=fixture(),p=f.refresh();await new Promise(resolve=>setImmediate(resolve));
 f.current.current='B';f.auth.current='B';f.version.current++;
 f.calls[0].resolve({error:{code:'42501'}});f.calls[1].resolve({data:[]});f.calls[2].resolve({data:null});
 a.equal(await p,undefined);a.deepEqual(f.updates,[]);
});

test('rejects cross-account history and roles even with a valid wallet',{timeout:2000},async()=>{
 for(const [history,role] of [[[{id:'foreign',source_user_id:'B',destination_user_id:'C'}],null],[[],{user_id:'B',role:'owner'}],[null,null]]){
  const f=fixture(),p=f.refresh();await new Promise(resolve=>setImmediate(resolve));
  f.calls[0].resolve({data:{user_id:'A',balance_cents:100,reserved_cents:20}});
  f.calls[1].resolve({data:history});f.calls[2].resolve({data:role});
  a.equal(await p,false);a.equal(f.verified.current,null);a.deepEqual(f.updates,[['wallet',null],['operations',[]],['role',null]]);
 }
});

test('enabled receipt history joins protected account snapshot without direct history fallback',async()=>{
 const rows=[{id:'receipt',source_user_id:'A',receipt_status:'legacy_unverified'}];
 let calls=0;
 const f=fixture({receiptEnabled:true,receiptRead:async(id,signal)=>{a.equal(id,'A');a.equal(signal.aborted,false);calls++;return rows;}});
 const p=f.refresh();await new Promise(resolve=>setImmediate(resolve));
 a.equal(calls,1);a.deepEqual(f.calls.map(x=>x.table),['mwd_wallets','mwd_admin_roles']);
 f.calls[0].resolve({data:{user_id:'A',balance_cents:100,reserved_cents:20}});f.calls[1].resolve({data:null});
 a.equal(await p,true);a.deepEqual(f.updates[1],['operations',rows]);
});
test('receipt failure closes account gate without fallback',async()=>{
 const f=fixture({receiptEnabled:true,receiptRead:async()=>{throw Error('RECEIPT_HISTORY_UNAVAILABLE');}});
 const p=f.refresh();await new Promise(resolve=>setImmediate(resolve));
 f.calls[0].resolve({data:{user_id:'A',balance_cents:100,reserved_cents:20}});f.calls[1].resolve({data:null});
 a.equal(await p,false);a.equal(f.verified.current,null);a.deepEqual(f.updates,[['wallet',null],['operations',[]],['role',null]]);
 a.deepEqual(f.calls.map(x=>x.table),['mwd_wallets','mwd_admin_roles']);
});
