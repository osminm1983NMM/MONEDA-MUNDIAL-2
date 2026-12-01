'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {generate,blob}=require('../proposals/prepare-merchant-history-android.cjs');
const {validateReceiptHistory}=require('../proposals/merchant-receipt-history-client.cjs');
const root=path.resolve(__dirname,'../..');
const original=fs.readFileSync(path.join(root,'App.js'),'utf8');
const decoder=fs.readFileSync(path.join(root,'scripts/proposals/merchant-receipt-history-client.cjs'),'utf8');
const candidate=generate(original,decoder);
const A='00000000-0000-4000-8000-000000000001',B='00000000-0000-4000-8000-000000000002';
const row={id:'20000000-0000-4000-8000-000000000001',kind:'transfer',source_user_id:A,destination_user_id:B,amount_cents:100,created_at:'2026-11-30T15:00:00Z',receipt_status:'legacy_unverified'};
const wallet={user_id:A,balance_cents:1000,reserved_cents:0};
test('candidate is deterministic, off by default, and source stays frozen',()=>{
 assert.equal(blob(original),'876bd447c6c3eaa6c9116c54939744526e076855');
 assert.equal(candidate.module,decoder);
 assert.match(candidate.app,/const DEMO_RECEIPT_HISTORY_V2_ENABLED = false;/);
 assert.match(candidate.app,/DEMO_RECEIPT_HISTORY_V2_ENABLED \? op\.label/);
 assert.deepEqual(generate(original,decoder),candidate);
 assert.throws(()=>generate(original+'\n',decoder));
 assert.throws(()=>generate(original,decoder+'\n'));
 assert.equal(fs.readFileSync(path.join(root,'App.js'),'utf8'),original);
});
function harness(enabled,history,{stale=false}={}){
 const begin=candidate.app.indexOf('  async function refreshAccount(id = userId)');
 const end=candidate.app.indexOf('  async function authenticate(action)',begin);
 assert.ok(begin>=0&&end>begin);
 const source=candidate.app.slice(begin,end);
 const calls=[],state={};
 const ref={current:0},verified={current:null};
 function query(table,data){
  const builder={select(){return this;},eq(){return this;},or(){return this;},order(){return this;},limit(){return this;},
   single(){return this;},maybeSingle(){return this;},
   abortSignal(signal){assert.equal(signal,'fixture-signal');return this;},
   then(resolve,reject){return Promise.resolve(data).then(resolve,reject);}};
  calls.push(table);return builder;
 }
 const deps={DEMO_RECEIPT_HISTORY_V2_ENABLED:enabled,validateReceiptHistory,userId:A,
 isCurrentUser:()=>!stale||calls.length===0,recoveryActorRef:{current:null},refreshAccountVersionRef:ref,verifiedWalletRef:verified,
 setSyncing:v=>state.syncing=v,setSyncNotice:v=>state.notice=v,setWallet:v=>state.wallet=v,
 setOperations:v=>state.operations=v,setAdminRole:v=>state.admin=v,
 message:(...v)=>state.message=v,availableWalletCents:w=>w?.balance_cents??null,syncErrorMessage:e=>String(e.message),
 readAccountWithDeadline:fn=>fn('fixture-signal'),
 supabase:{from:name=>query(name,name==='mwd_wallets'?{data:wallet}:name==='mwd_admin_roles'?{data:{role:'owner'}}:history),
 rpc:name=>query(name,history)}};
 const refresh=new Function(...Object.keys(deps),source+'\nreturn refreshAccount;')(...Object.values(deps));
 return {refresh,calls,state,verified};
}
test('disabled candidate retains current direct history read',async()=>{
 const h=harness(false,{data:[row]});
 assert.equal(await h.refresh(),true);
 assert.deepEqual(h.calls,['mwd_wallets','mwd_operations','mwd_admin_roles']);
 assert.equal(h.state.operations[0],row);
});
test('enabled candidate validates v2 before exposing snapshot',async()=>{
 const h=harness(true,{data:[row]});
 assert.equal(await h.refresh(),true);
 assert.deepEqual(h.calls,['mwd_wallets','mwd_history_receipts_v2_demo','mwd_admin_roles']);
 assert.equal(h.state.operations[0].label,'Movimiento histórico sin comprobante verificado');
 assert.equal(h.verified.current,wallet);
});
test('enabled failed or foreign history does not downgrade or retain wallet',async()=>{
 for(const response of [{error:new Error('revoked')},{data:[{...row,source_user_id:B,destination_user_id:B}]},{data:null}]){
  const h=harness(true,response);
  assert.equal(await h.refresh(),false);
  assert.equal(h.state.wallet,null);
  assert.deepEqual(h.state.operations,[]);
  assert.equal(h.state.admin,null);
  assert.equal(h.verified.current,null);
  assert.equal(h.calls.includes('mwd_operations'),false);
 }
});
test('late account snapshot is not committed',async()=>{
 const h=harness(true,{data:[row]},{stale:true});
 assert.equal(await h.refresh(),undefined);
 assert.equal(h.state.operations,undefined);
 assert.equal(h.verified.current,null);
});
