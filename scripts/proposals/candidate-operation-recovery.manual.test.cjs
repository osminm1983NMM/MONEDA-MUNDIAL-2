'use strict';
// Manual-only tests of actual executeOperation source, no network or real storage.
// Requires explicit authorization for this new revision.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {readPending,classifyOperationRecovery,formatMWD} = require('../../candidate-financial-guards.js');
const app = fs.readFileSync(path.join(__dirname,'../../App.js'),'utf8');
const start = app.indexOf('  async function executeOperation(intent, actor, epoch) {');
const end = app.indexOf('  function reviewPendingOperation()',start);
assert.ok(start>=0 && end>start);
for (const gate of ['const DEMO_NETWORK_APPROVED = false;','const supabase = null;']) assert.ok(app.includes(gate));
const A='00000000-0000-4000-8000-000000000001';
const P={userId:A,id:'11111111-1111-4111-8111-111111111111',type:'transfer',cents:100,code:'MWD-0123456789ABCDEF'};
const processed={mode:'sandbox_only',realPaymentsEnabled:false,requestId:P.id,operationId:'22222222-2222-4222-8222-222222222222',kind:'transfer',amountCents:100,recipientCode:P.code,status:'processed'};
function harness({result=processed,sync=true,readError=false,changeAccount=false}={}) {
  const state={journal:JSON.stringify(P),wallet:{user_id:A,balance_cents:500},messages:[],notice:'',writes:0,removed:0,refreshes:0,syncing:false};
  const actor={current:A},epoch={current:1},version={current:3},retry={current:null};
  const c=vm.createContext({
    busyRef:{current:false},swapLockRef:{current:false},pickupLockRef:{current:false},authLockRef:{current:false},
    accountActorRef:actor,accountEpochRef:epoch,accountReadVersionRef:version,retryRef:retry,
    transferConfirmationRef:{current:{invalidate(){}}},readPending,classifyOperationRecovery,formatMWD,
    AsyncStorage:{async getItem(){if(readError)throw Error('storage');return state.journal;},async removeItem(){state.removed++;state.journal=null;}},
    supabase:{auth:{async getSession(){return {data:{session:{user:{id:A}}}};}},async rpc(){state.writes++;throw Error('Unexpected mutation');}},
    async readFinancialRpc(){return {data:result};},
    clearAccountSnapshot(){state.wallet=null;},setSyncing(v){state.syncing=v;},setSyncNotice(v){state.notice=v;},
    setScreen(){},setAmount(){},setRecipientCode(){},setBusy(){},message(title,body){state.messages.push({title,body});},
    async refreshAccount(){state.refreshes++;if(!sync)state.wallet=null;if(changeAccount){actor.current=null;epoch.current++;}return sync;}
  });
  vm.runInContext(app.slice(start,end)+'\nthis.execute=executeOperation;',c);
  return {state,version,retry,run:()=>c.execute(null,A,1)};
}
test('unknown recovery clears stale snapshot and retains journal',async()=>{
  const h=harness({result:{...processed,requestId:'different'}});
  await h.run();assert.equal(h.state.wallet,null);assert.equal(h.version.current,4);
  assert.ok(h.state.journal);assert.equal(h.state.removed,0);assert.equal(h.state.writes,0);
});
test('unreadable journal clears stale snapshot without mutation',async()=>{
  const h=harness({readError:true});await h.run();
  assert.equal(h.state.wallet,null);assert.equal(h.state.removed,0);assert.equal(h.state.writes,0);
});
test('confirmed prior transfer with failed refresh is not resent',async()=>{
  const h=harness({sync:false});await h.run();
  assert.equal(h.state.removed,1);assert.equal(h.state.writes,0);assert.equal(h.state.wallet,null);
  assert.match(h.state.messages.at(-1).body,/aún no están verificados/);
});
test('account change during refresh suppresses obsolete confirmation',async()=>{
  const h=harness({changeAccount:true});await h.run();
  assert.equal(h.state.writes,0);assert.equal(h.state.messages.length,0);
});
