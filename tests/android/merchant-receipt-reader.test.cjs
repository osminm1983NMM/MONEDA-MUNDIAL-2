'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {parseReceiptHistory,receiptLabel,createReceiptHistoryReader}=require('../../merchant-receipt-reader');
const A='00000000-0000-0000-0000-000000000001',B='00000000-0000-0000-0000-000000000002',C='00000000-0000-0000-0000-000000000003';
const row={id:'00000000-0000-0000-0000-000000000010',kind:'transfer',source_user_id:A,destination_user_id:B,amount_cents:100,created_at:'2026-12-04T15:00:00+00:00',receipt_status:'ordinary'};
test('three explicit labels; never infer verification from legacy booleans or extra fields',()=>{
 for(const [status,label] of [['ordinary','Transferencia enviada'],['legacy_unverified','Movimiento histórico — recibo no verificado'],['merchant_verified','Pago comercial ficticio enviado']]){
  const [parsed]=parseReceiptHistory([{...row,receipt_status:status,is_merchant_payment:true,private_extra:'ignore'}],A);
  assert.equal(receiptLabel(parsed,A),label);
  assert.equal(Object.keys(parsed).length,7);
 }
 assert.equal(receiptLabel(parseReceiptHistory([{...row,receipt_status:'merchant_verified'}],B)[0],B),'Pago comercial ficticio recibido');
 const contribution={...row,kind:'contribution',destination_user_id:null};
 assert.equal(receiptLabel(parseReceiptHistory([contribution],A)[0],A),'Aportación ficticia');
});
test('reject malformed, duplicated, unrelated and falsely classified data',()=>{
 for(const data of [[{...row,receipt_status:null}],[{...row,receipt_status:'unknown'}],[{...row,receipt_status:undefined,is_merchant_payment:true}],[{...row,amount_cents:1.5}],[{...row,amount_cents:0}],[{...row,created_at:'invalid'}],[{...row,source_user_id:B,destination_user_id:C}],[{...row,kind:'contribution',receipt_status:'merchant_verified'}],[row,row],Array(51).fill(row)])assert.throws(()=>parseReceiptHistory(data,A),/RECEIPT_HISTORY_INVALID/);
 assert.deepEqual(parseReceiptHistory([],A),[]);
});
function fixture({enabled=true,response={data:[row]},after,whileRead}={}){
 let calls=0,revision=0,actor=A,sessions=0;
 const client={auth:{async getSession(){sessions++;return {data:{session:sessions===1?{user:{id:A},access_token:'fixture'}:after||{user:{id:actor},access_token:'fixture'}}};}},rpc(name,args){calls++;assert.equal(name,'mwd_history_receipts_v2_demo');assert.deepEqual(args,{});return {async abortSignal(signal){assert.equal(signal.aborted,false);if(whileRead)whileRead({changeRevision:()=>revision++,changeActor:()=>{actor=B;}});return response;}};}};
 const reader=createReceiptHistoryReader({client,enabled,isCurrentUser:id=>id===actor,getSessionRevision:()=>revision});
 return {reader,calls:()=>calls,sessions:()=>sessions};
}
test('default/disabled mode never reads server or session',async()=>{
 const f=fixture({enabled:false});await assert.rejects(f.reader(A),/DISABLED/);assert.equal(f.calls(),0);assert.equal(f.sessions(),0);
 const client={auth:{getSession(){throw Error('unexpected');}}};
 await assert.rejects(createReceiptHistoryReader({client,isCurrentUser:()=>true,getSessionRevision:()=>0})(A),/DISABLED/);
});
test('enabled adapter reads exact v2 RPC and validates results',async()=>{
 const f=fixture();assert.deepEqual(await f.reader(A),[row]);assert.equal(f.calls(),1);assert.equal(f.sessions(),2);
});
test('reject RPC unavailable; no fallback to unverified history',async()=>{
 const f=fixture({response:{error:{code:'PGRST202'}}});await assert.rejects(f.reader(A),/UNAVAILABLE/);assert.equal(f.calls(),1);
});
test('reject session rotation, revision change and account switch',async()=>{
 for(const options of [{after:{user:{id:A},access_token:'rotated'}},{whileRead:x=>x.changeRevision()},{whileRead:x=>x.changeActor()}]){
  const f=fixture(options);await assert.rejects(f.reader(A),/SESSION_CHANGED/);
 }
});
test('pre-aborted request never accesses session or RPC',async()=>{
 const f=fixture(),controller=new AbortController();controller.abort();await assert.rejects(f.reader(A,controller.signal),/SESSION_CHANGED/);assert.equal(f.calls(),0);assert.equal(f.sessions(),0);
});

test('honors deployed operation shape and integer-cent bounds',()=>{
 for(const candidate of [{...row,source_user_id:null},{...row,amount_cents:100000001},{...row,kind:'contribution',destination_user_id:B}])assert.throws(()=>parseReceiptHistory([candidate],A),/RECEIPT_HISTORY_INVALID/);
 for(const amount_cents of [1,100000000])assert.equal(parseReceiptHistory([{...row,amount_cents}],A)[0].amount_cents,amount_cents);
 assert.equal(parseReceiptHistory([{...row,kind:'contribution',destination_user_id:null}],A)[0].kind,'contribution');
});

// Prepared regression coverage; execution requires the approved test block.
test('UUID comparisons are case-insensitive; reject disguised self-transfers',()=>{
 const lower='aaaaaaaa-0000-4000-8000-000000000001';
 const upper=lower.toUpperCase();
 const valid={...row,source_user_id:upper,destination_user_id:B};
 assert.equal(receiptLabel(parseReceiptHistory([valid],lower)[0],lower),'Transferencia enviada');
 assert.throws(()=>parseReceiptHistory([{...valid,destination_user_id:lower}],lower),/RECEIPT_HISTORY_INVALID/);
 assert.throws(()=>receiptLabel({...row,source_user_id:B,destination_user_id:C},A),/RECEIPT_HISTORY_INVALID/);
 assert.throws(()=>receiptLabel({...row,kind:'contribution',destination_user_id:null,receipt_status:'merchant_verified'},A),/RECEIPT_HISTORY_INVALID/);
});
