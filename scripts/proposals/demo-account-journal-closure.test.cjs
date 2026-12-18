// Isolated regression suite. No network, real sessions, Supabase or device.
// Manual only: node --test scripts/proposals/demo-account-journal-closure.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
async function load(name) {
  const source = await fs.readFile(path.resolve(__dirname, '../..', name), 'utf8');
  return import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
}
const projection = load('account-projection.js');
const journal = load('operation-journal.js');
const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const request = '33333333-3333-4333-8333-333333333333';
const other = '44444444-4444-4444-8444-444444444444';
const operationId = '55555555-5555-4555-8555-555555555555';
const code = 'MWD-0123456789ABCDEF';
const date = '2026-12-18T00:00:00Z';
const wallet = {user_id:A, account_code:code, balance_cents:1000, reserved_cents:200};
const row = {id:other, kind:'transfer', source_user_id:A, destination_user_id:B, amount_cents:50, created_at:date};
const operation = {v:1,actor:A,id:request,type:'transfer',cents:50,code};
const status = {mode:'sandbox_only',realPaymentsEnabled:false,status:'processed',requestId:request,
  operationId,kind:'transfer',amountCents:50,createdAt:date,recipientCode:code};
function fixture(options = {}) {
  const records = new Map();
  const secure = {
    WHEN_UNLOCKED_THIS_DEVICE_ONLY:1,
    isAvailableAsync:async()=>!options.unavailable,
    getItemAsync:async key=>records.get(key) ?? null,
    setItemAsync:async(key,value)=>{if (!options.dropWrite) records.set(key,value);},
    deleteItemAsync:async key=>{if (!options.dropDelete) records.delete(key);},
  };
  const legacy = {getItem:async()=>options.legacy ?? null};
  return {records,secure,legacy};
}
test('wallet availability and invalid numeric bounds',async()=>{
  const {availableWalletCents:f}=await projection;
  assert.equal(f(wallet),800);
  for(const patch of [{reserved_cents:1001},{balance_cents:-1},{reserved_cents:-1},{balance_cents:1.5},{balance_cents:'1000'},{balance_cents:Number.MAX_SAFE_INTEGER+1}])
    assert.equal(f({...wallet,...patch}),null);
});
test('account projection rejects foreign wallet, role and history',async()=>{
  const {validateAccountProjection:f}=await projection;
  assert.throws(()=>f(A,{...wallet,user_id:B},[row],null),/ACCOUNT_PROJECTION_INVALID/);
  assert.throws(()=>f(A,wallet,[row],{user_id:B,role:'owner'}),/ACCOUNT_PROJECTION_INVALID/);
  assert.throws(()=>f(A,wallet,[{...row,source_user_id:B}],null),/ACCOUNT_HISTORY_INVALID/);
});
test('account projection rejects duplicates and invalid dates/amounts',async()=>{
  const {validateAccountProjection:f}=await projection;
  for(const rows of [[row,row],[{...row,created_at:'invalid'}],[{...row,amount_cents:0}],[{...row,amount_cents:1.5}]])
    assert.throws(()=>f(A,wallet,rows,null),/ACCOUNT_HISTORY_INVALID/);
});
test('valid account projection is immutable',async()=>{
  const {validateAccountProjection:f}=await projection;
  const p=f(A,wallet,[row],null);
  assert.equal(p.wallet.user_id,A);
  assert.ok(Object.isFrozen(p)&&Object.isFrozen(p.wallet)&&Object.isFrozen(p.history)&&Object.isFrozen(p.history[0]));
});
test('journal identical save is idempotent and survives a new instance',async()=>{
  const {createOperationJournal:f}=await journal;
  const {secure,legacy,records}=fixture();
  const j=f(secure,legacy);
  assert.deepEqual(await j.save(A,operation),operation);
  assert.deepEqual(await j.save(A,operation),operation);
  assert.equal(records.size,1);
  assert.deepEqual(await f(secure,legacy).read(A),operation);
  assert.equal(await j.read(B),null);
});
test('concurrent distinct requests cannot overwrite a pending operation',async()=>{
  const {createOperationJournal:f}=await journal;
  const {secure,legacy}=fixture();
  const j=f(secure,legacy);
  const results=await Promise.allSettled([j.save(A,operation),j.save(A,{...operation,id:other})]);
  assert.equal(results[0].status,'fulfilled');
  assert.equal(results[1].status,'rejected');
  assert.match(results[1].reason.message,/JOURNAL_CONFLICT/);
  assert.deepEqual(await j.read(A),operation);
});
test('secure storage unavailable or legacy record blocks writes',async()=>{
  const {createOperationJournal:f}=await journal;
  for(const [opts,error] of [[{unavailable:true},/JOURNAL_SECURE_STORAGE_UNAVAILABLE/],[{legacy:'pending'},/JOURNAL_LEGACY_RECORD_REQUIRES_REVIEW/]]){
    const {secure,legacy,records}=fixture(opts);
    await assert.rejects(f(secure,legacy).save(A,operation),error);
    assert.equal(records.size,0);
  }
});
test('corrupt and foreign actor records fail closed',async()=>{
  const {createOperationJournal:f}=await journal;
  const {secure,legacy,records}=fixture();
  const key='mwd.demo.operation.v1.'+A;
  records.set(key,'not json');
  await assert.rejects(f(secure,legacy).read(A));
  records.set(key,JSON.stringify({...operation,actor:B}));
  await assert.rejects(f(secure,legacy).read(A),/JOURNAL_RECORD_INVALID/);
});
test('failed durable write never reports success',async()=>{
  const {createOperationJournal:f}=await journal;
  const {secure,legacy}=fixture({dropWrite:true});
  await assert.rejects(f(secure,legacy).save(A,operation));
});
test('processed status must match request, kind, amount, recipient and DEMO mode',async()=>{
  const {matchesProcessedStatus:f}=await journal;
  assert.equal(f(operation,status),true);
  for(const patch of [{requestId:other},{kind:'contribution'},{amountCents:51},{recipientCode:'MWD-AAAAAAAAAAAAAAAA'},{mode:'live'},{realPaymentsEnabled:true},{createdAt:'invalid'},{operationId:'invalid'},{amountCents:'050'}])
    assert.equal(f(operation,{...status,...patch}),false);
});
test('unconfirmed status never authorizes another request or live mode',async()=>{
  const {matchesUnconfirmedStatus:f}=await journal;
  const s={mode:'sandbox_only',realPaymentsEnabled:false,status:'unconfirmed',requestId:request};
  assert.equal(f(operation,s),true);
  for(const patch of [{requestId:other},{realPaymentsEnabled:true},{status:'processed'},{mode:'live'}])
    assert.equal(f(operation,{...s,...patch}),false);
});
test('journal remains until matching server confirmation; receipt contains matching IDs',async()=>{
  const {createOperationJournal:f,createDemoReceipt:r}=await journal;
  const {secure,legacy}=fixture();
  const j=f(secure,legacy);
  await j.save(A,operation);
  await assert.rejects(j.clearConfirmed(A,operation,{...status,requestId:other}),/JOURNAL_CONFIRMATION_MISMATCH/);
  assert.deepEqual(await j.read(A),operation);
  assert.throws(()=>r(operation,{...status,amountCents:51}),/RECEIPT_STATUS_INVALID/);
  const receipt=r(operation,status);
  assert.equal(receipt.requestId,request);
  assert.equal(receipt.operationId,operationId);
  assert.equal(receipt.actor,A);
  await j.clearConfirmed(A,operation,status);
  assert.equal(await j.read(A),null);
});
test('failed deletion does not report confirmed journal clearance',async()=>{
  const {createOperationJournal:f}=await journal;
  const {secure,legacy}=fixture({dropDelete:true});
  const j=f(secure,legacy);
  await j.save(A,operation);
  await assert.rejects(j.clearConfirmed(A,operation,status),/JOURNAL_CLEAR_NOT_VERIFIED/);
  assert.deepEqual(await j.read(A),operation);
});
