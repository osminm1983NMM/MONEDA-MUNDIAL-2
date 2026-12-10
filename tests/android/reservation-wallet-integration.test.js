'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {availableWalletCents,canStartVerifiedWalletOperation}=require('../../wallet-availability');
const source=fs.readFileSync(require('node:path').join(__dirname,'../../App.js'),'utf8');
const start=source.indexOf('  async function executeOperation(');
const end=source.indexOf('  async function logout(',start);
assert.ok(start>=0&&end>start,'Missing operation handlers');
const handlers=source.slice(start,end);
const requestId='469bea32-c0b9-43bd-b2e4-cadcaf0a3883';
const code='MWD-0123456789ABCDEF';
const wallet={user_id:'A',account_code:'MWD-1111111111111111',balance_cents:10000,reserved_cents:3000};
function fixture({snapshot=wallet,amount='70',pending=null,actor='A'}={}){
 const calls=[],alerts=[],confirmations=[],writes=[],removed=[],visible=[];
 const verifiedWalletRef={current:snapshot},pendingRef={current:pending},busyRef={current:false},version={current:0};
 const stored=new Map(pending?[['A',JSON.stringify(pending)]]:[]);
 const values={
  userId:actor,isFinancialAction:id=>id===actor,accountPrivacyRef:{current:{blocked:false}},recoveryActorRef:{current:null},
  busyRef,pendingRef,verifiedWalletRef,refreshAccountVersionRef:version,
  pendingOperation:pending,pendingOperationRecoveryError:'',
  amount,amountToCents:s=>Math.round(Number(s)*100),recipientCode:code,
  availableWalletCents,canStartVerifiedWalletOperation,
  formatMWD:String,confirmSessionAction:(...args)=>confirmations.push(args),
  AsyncStorage:{getItem:async k=>stored.get(k)??null,setItem:async(k,v)=>{stored.set(k,v);writes.push(JSON.parse(v));},removeItem:async k=>{stored.delete(k);removed.push(k);}},
  pendingOperationStorageKey:id=>id,parsePendingOperation:JSON.parse,
  setBusy:()=>{},setPendingOperation:v=>visible.push(v),setPendingOperationRecoveryError:()=>{},
  setAmount:()=>{},setRecipientCode:()=>{},setScreen:()=>{},setSyncing:()=>{},setWallet:()=>{},
  message:(...args)=>alerts.push(args),refreshAccount:async()=>true,
  isDefinitiveRpcRejection:()=>false,uniqueRequestId:()=>requestId,
  supabase:{rpc:async(name,args)=>{
   calls.push({name,args,snapshot:verifiedWalletRef.current,version:version.current});
   if(name==='mwd_operation_status_demo')return {data:{status:'unconfirmed'}};
   return {data:{status:'ok',operation_id:requestId}};
  }}
 };
 const api=new Function(...Object.keys(values),handlers+';return {executeOperation,prepareOperation};')(...Object.values(values));
 return {...api,calls,alerts,confirmations,writes,removed,visible,verifiedWalletRef,version};
}
test('actual preparation rejects reserved funds and accepts exactly the available amount',()=>{
 const over=fixture({amount:'70.01'});over.prepareOperation('transfer');
 assert.equal(over.confirmations.length,0);assert.equal(over.alerts[0][0],'Saldo disponible insuficiente');
 const exact=fixture();exact.prepareOperation('transfer');assert.equal(exact.confirmations.length,1);
});
test('actual execution checks snapshot again after preparation before persisting or sending',async()=>{
 const f=fixture();f.prepareOperation('transfer');assert.equal(f.confirmations.length,1);
 f.verifiedWalletRef.current={...wallet,reserved_cents:3001};
 await f.confirmations[0][2]();
 assert.equal(f.calls.length,0);assert.equal(f.writes.length,0);
 assert.equal(f.alerts[0][0],'Saldo no verificado o insuficiente');
});
test('missing, malformed or foreign verified snapshots cannot start a new debit',async()=>{
 for(const snapshot of [null,{...wallet,reserved_cents:undefined},{...wallet,user_id:'B'},{...wallet,reserved_cents:10001}]){
  const f=fixture({snapshot});await f.executeOperation('contribution',100,'');
  assert.equal(f.calls.length,0);assert.equal(f.writes.length,0);
 }
});
test('recovery preserves the original reference even without a spendable wallet',async()=>{
 const pending={userId:'A',type:'transfer',cents:7000,code,id:requestId};
 const f=fixture({snapshot:null,pending});f.prepareOperation('transfer');assert.equal(f.confirmations.length,1);
 await f.confirmations[0][2]();
 assert.deepEqual(f.calls.map(c=>c.name),['mwd_operation_status_demo','mwd_transfer_demo']);
 assert.equal(f.calls[1].args.p_request_id,requestId);
 assert.equal(f.writes.length,0);assert.deepEqual(f.removed,['A']);
});
test('different request parameters cannot bypass the available balance using a pending reference',async()=>{
 const pending={userId:'A',type:'transfer',cents:7000,code,id:requestId};
 const f=fixture({snapshot:null,pending,amount:'70.01'});
 f.prepareOperation('transfer');assert.equal(f.confirmations.length,0);
 await f.executeOperation('transfer',7001,code);
 assert.equal(f.calls.length,0);assert.equal(f.writes.length,0);assert.equal(f.removed.length,0);
});
test('a new debit persists the request and invalidates verified wallet before the RPC',async()=>{
 const f=fixture();await f.executeOperation('transfer',7000,code);
 assert.equal(f.writes.length,1);assert.equal(f.writes[0].id,requestId);
 assert.equal(f.calls.length,1);assert.equal(f.calls[0].args.p_request_id,requestId);
 assert.equal(f.calls[0].snapshot,null);assert.equal(f.calls[0].version,1);
 assert.deepEqual(f.removed,['A']);
});
