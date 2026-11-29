'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs');
const {createQuoteReader}=require('../../remittance-quote');
const source=fs.readFileSync('App.js','utf8');
const start=source.indexOf('  async function refreshAccount('),end=source.indexOf('  async function authenticate(',start);
a.ok(start>=0&&end>start);
const helperStart=source.indexOf('function validateReceiptHistory('),helperEnd=source.indexOf('function pickupStatusLabel(',helperStart);
a.ok(helperStart>=0&&helperEnd>helperStart);
const {validateReceiptHistory,receiptHistoryLabel}=new Function(source.slice(helperStart,helperEnd)+'return {validateReceiptHistory,receiptHistoryLabel};')();
function fixture(enabled=false){
 const calls=[],updates=[],notices=[],messages=[],sync=[],version={current:0},current={current:'A'};
 const supabase={rpc(name){return this.from(name);},from(table){
  const q={select(){return q;},eq(){return q;},or(){return q;},order(){return q;},limit(){return q;},single(){return q;},maybeSingle(){return q;},abortSignal(signal){q.signal=signal;return q;},then(resolve,reject){return new Promise((ok,no)=>calls.push({table,signal:q.signal,resolve:ok,reject:no})).then(resolve,reject);}};
  return q;
 }};
 const read=createQuoteReader(1);
 const refresh=new Function('userId','isCurrentUser','currentUserRef','refreshAccountVersionRef','setSyncing','setSyncNotice','supabase','setWallet','setOperations','setAdminRole','message','syncErrorMessage','readAccountWithDeadline','VERIFIED_RECEIPT_HISTORY_ENABLED','validateReceiptHistory',source.slice(start,end)+'return refreshAccount;')('A',id=>id===current.current,current,version,v=>sync.push(v),v=>notices.push(v),supabase,v=>updates.push(['wallet',v]),v=>updates.push(['operations',v]),v=>updates.push(['role',v]),(...v)=>messages.push(v),e=>e?.message,(fn)=>read(fn,25),enabled,validateReceiptHistory);
 const complete=offset=>{calls[offset].resolve({data:{balance_cents:100}});calls[offset+1].resolve({data:[]});calls[offset+2].resolve({data:{role:null}});};
 return {refresh,calls,updates,notices,messages,sync,version,current,complete};
}
test('wallet read times out even when transport ignores abort, and permits recovery after settlement',{timeout:2000},async()=>{
 const f=fixture();
 a.equal(await f.refresh(),false);a.equal(f.calls.length,3);a.ok(f.calls.every(x=>x.signal.aborted));
 a.equal(f.sync.at(-1),false);a.equal(f.updates.length,0);
 a.equal(await f.refresh(),false);a.equal(f.calls.length,3);
 f.complete(0);await new Promise(resolve=>setImmediate(resolve));
 const next=f.refresh();await new Promise(resolve=>setImmediate(resolve));f.complete(3);
 a.equal(await next,true);a.equal(f.updates.length,3);a.equal(f.sync.at(-1),false);
});
test('wallet read rejection does not release capacity while sibling reads remain pending',{timeout:2000},async()=>{
 const f=fixture(),p=f.refresh();await new Promise(resolve=>setImmediate(resolve));
 f.calls[0].reject(Error('network'));a.equal(await p,false);
 a.equal(await f.refresh(),false);a.equal(f.calls.length,3);
 f.calls[1].resolve({data:[]});f.calls[2].resolve({data:null});
 await new Promise(resolve=>setImmediate(resolve));
 a.equal(f.updates.length,0);
});
test('superseded wallet response cannot update a different account',{timeout:2000},async()=>{
 const f=fixture(),p=f.refresh();await new Promise(resolve=>setImmediate(resolve));
 f.current.current='B';f.version.current++;f.complete(0);
 a.equal(await p,undefined);a.equal(f.updates.length,0);
});

const sample=(overrides={})=>({id:'op1',kind:'transfer',source_user_id:'A',destination_user_id:'B',amount_cents:100,created_at:'2026-11-28T12:00:00Z',receipt_status:'merchant_verified',...overrides});
test('receipt history uses explicit server classifications and rejects foreign, duplicate or malformed rows',()=>{
 const rows=[sample(),sample({id:'op2',receipt_status:'legacy_unverified'}),sample({id:'op3',receipt_status:'ordinary'})];
 a.deepEqual(validateReceiptHistory(rows,'A'),rows);
 a.equal(receiptHistoryLabel(rows[0],true),'Pago comercial verificado');
 a.equal(receiptHistoryLabel(rows[0],false),'Cobro comercial verificado');
 a.equal(receiptHistoryLabel(rows[1],true),'Movimiento histórico sin recibo verificado');
 a.equal(receiptHistoryLabel(rows[2],true),'Transferencia enviada');
 a.equal(receiptHistoryLabel(sample({receipt_status:undefined}),true),'Movimiento enviado');
 for(const bad of [[sample({source_user_id:'B',destination_user_id:'C'})],[sample(),sample()],[sample({receipt_status:null})],[sample({amount_cents:-1})],[sample({amount_cents:1.5})],[sample({created_at:'invalid'})],[sample({kind:'contribution'})],null,Array.from({length:51},(_,i)=>sample({id:String(i)}))]) {
  a.throws(()=>validateReceiptHistory(bad,'A'),/Historial de recibos no disponible/);
 }
});
test('versioned history rejects foreign rows before publishing wallet or operations, without fallback',{timeout:2000},async()=>{
 const f=fixture(true),p=f.refresh();await new Promise(resolve=>setImmediate(resolve));
 a.equal(f.calls.length,3);a.equal(f.calls[1].table,'mwd_history_receipts_v2_demo');
 f.calls[0].resolve({data:{balance_cents:100}});
 f.calls[1].resolve({data:[sample({source_user_id:'B',destination_user_id:'C'})]});
 f.calls[2].resolve({data:null});
 a.equal(await p,false);a.equal(f.updates.length,0);a.equal(f.calls.length,3);
});
test('versioned history accepts own valid receipts and preserves account refresh fence',{timeout:2000},async()=>{
 const f=fixture(true),p=f.refresh();await new Promise(resolve=>setImmediate(resolve));
 f.calls[0].resolve({data:{balance_cents:100}});f.calls[1].resolve({data:[sample()]});f.calls[2].resolve({data:null});
 a.equal(await p,true);a.deepEqual(f.updates[1],['operations',[sample()]]);
 const g=fixture(true),q=g.refresh();await new Promise(resolve=>setImmediate(resolve));
 g.current.current='B';g.version.current++;
 g.calls[0].resolve({data:{balance_cents:100}});g.calls[1].resolve({data:[sample()]});g.calls[2].resolve({data:null});
 a.equal(await q,undefined);a.equal(g.updates.length,0);
});
