'use strict';
// Manual-only synthetic regression of the actual App.js refreshAccount function.
// Do not run without explicit authorization for the exact revision.
// No React Native runtime, database, device, credentials or network.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {createBoundedReader, availableWalletCents, validAccountHistory} = require('../../candidate-financial-guards.js');
const app = fs.readFileSync(path.join(__dirname,'../../App.js'),'utf8');
const start = app.indexOf('  async function refreshAccount(id = userId) {');
const end = app.indexOf('  async function authenticate(action) {',start);
assert.ok(start >= 0 && end > start);
for (const gate of ['const DEMO_NETWORK_APPROVED = false;', 'const DEMO_RECEIPT_HISTORY_ENABLED = false;', 'const supabase = null;']) assert.ok(app.includes(gate));
const source = app.slice(start,end);
const A='00000000-0000-4000-8000-000000000001';
const B='00000000-0000-4000-8000-000000000002';
const session = id => ({data:{session:id ? {user:{id}} : null},error:null});
const deferred = () => {let resolve; const promise=new Promise(r=>{resolve=r}); return {promise,resolve};};
const tick = () => new Promise(r=>setImmediate(r));
const wallet = id => ({data:{user_id:id,account_code:'MWD-AAAAAAAAAAAAAAAA',balance_cents:5000,reserved_cents:1000},error:null});
function harness({getSession=()=>session(A),dataGate=null,timeout=80}={}) {
  const state={wallet:null,operations:[],admin:null,syncing:false,notices:[],messages:[],calls:0};
  const actor={current:A},version={current:0},verified={current:null};
  const reader=createBoundedReader(2);
  const c=vm.createContext({
    userId:A,accountActorRef:actor,accountReadVersionRef:version,verifiedWalletRef:verified,
    DEMO_RECEIPT_HISTORY_ENABLED:false,availableWalletCents,validAccountHistory,
    clearAccountSnapshot(){verified.current=null;state.wallet=null;state.operations=[];state.admin=null;},
    setSyncing(v){state.syncing=v},setSyncNotice(v){state.notices.push(v)},setScreen(){},
    setWallet(v){state.wallet=v},setOperations(v){state.operations=v},setAdminRole(v){state.admin=v},
    message(_,v){state.messages.push(v)},financialReadMessage(e){return e.message},
    readAccountWithDeadline: task=>reader(task,timeout),
    supabase:{auth:{getSession(){state.calls++;return getSession()}},from(table){
      let id=actor.current;
      const result=()=>table==='mwd_wallets' ? wallet(id) : {data:table==='mwd_operations'?[]:null,error:null};
      const q={select(){return q},eq(_,v){id=v;return q},or(){return q},order(){return q},limit(){return q},abortSignal(){return q},
        single(){return dataGate ? dataGate.promise : Promise.resolve(result())},
        maybeSingle(){return Promise.resolve(result())},
        then(resolve,reject){return Promise.resolve(result()).then(resolve,reject)}};
      return q;
    }}
  });
  vm.runInContext(source+'\nthis.runRefresh=refreshAccount;',c);
  return {state,actor,version,refresh:id=>c.runRefresh(id)};
}
test('valid reads plus matching session publish wallet and complete sync',{timeout:2000},async()=>{
  const h=harness();assert.equal(await h.refresh(A),true);assert.equal(h.state.wallet.user_id,A);assert.equal(h.state.syncing,false);
});
test('unresolved session times out and clears synchronization',{timeout:2000},async()=>{
  const d=deferred(),h=harness({getSession:()=>d.promise});
  try{assert.equal(await h.refresh(A),false);assert.equal(h.state.wallet,null);assert.equal(h.state.syncing,false);assert.ok(h.state.messages.includes('READ_TIMEOUT'))}
  finally{d.resolve(session(A));await tick()}
});
test('late session cannot publish timed-out balance',{timeout:2000},async()=>{
  const d=deferred(),h=harness({getSession:()=>d.promise});
  assert.equal(await h.refresh(A),false);d.resolve(session(A));await tick();assert.equal(h.state.wallet,null);
});
test('account A to B during final session read rejects A',{timeout:2000},async()=>{
  const d=deferred(),entered=deferred(),h=harness({getSession:()=>{entered.resolve();return d.promise},timeout:500});
  const p=h.refresh(A);await entered.promise;h.actor.current=B;h.version.current++;d.resolve(session(A));
  assert.equal(await p,false);assert.equal(h.state.wallet,null);
});
test('sign out and back into A still rejects stale revision',{timeout:2000},async()=>{
  const d=deferred(),entered=deferred(),h=harness({getSession:()=>{entered.resolve();return d.promise},timeout:500});
  const p=h.refresh(A);await entered.promise;h.actor.current=null;h.version.current++;h.actor.current=A;h.version.current++;d.resolve(session(A));
  assert.equal(await p,false);assert.equal(h.state.wallet,null);
});
test('missing, mismatched and error sessions fail closed',{timeout:2000},async()=>{
  for(const auth of [session(null),session(B),{error:new Error('auth error')},null]){
    const h=harness({getSession:()=>auth});assert.equal(await h.refresh(A),false);assert.equal(h.state.wallet,null);assert.equal(h.state.syncing,false);
  }
});
test('two unresolved sessions exhaust slots until actual settlement',{timeout:2000},async()=>{
  const d=deferred();let held=true;const h=harness({getSession:()=>held?d.promise:session(A)});
  try{
    assert.equal(await h.refresh(A),false);assert.equal(await h.refresh(A),false);
    assert.equal(await h.refresh(A),false);assert.equal(h.state.calls,2);assert.ok(h.state.messages.includes('READ_BUSY'));
    held=false;d.resolve(session(A));await tick();assert.equal(await h.refresh(A),true);assert.equal(h.state.calls,3);
  }finally{d.resolve(session(A));await tick()}
});
test('late data after timeout does not start a new session check',{timeout:2000},async()=>{
  const d=deferred(),h=harness({dataGate:d});
  assert.equal(await h.refresh(A),false);assert.equal(h.state.calls,0);d.resolve(wallet(A));await tick();
  assert.equal(h.state.calls,0);assert.equal(h.state.wallet,null);assert.equal(h.state.syncing,false);
});
