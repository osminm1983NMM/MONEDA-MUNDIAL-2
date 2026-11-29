const test=require('node:test'),assert=require('node:assert/strict');
const {createReservationWriter}=require('../../reservation-writer');
const A='00000000-0000-4000-8000-000000000001',B='00000000-0000-4000-8000-000000000002';
const R='10000000-0000-4000-8000-000000000001',S='10000000-0000-4000-8000-000000000002';
const result={id:S,amount_cents:3000,status:'held',currency:'MWD',expires_at:'2026-11-29T00:00:00Z',demoOnly:true,canPayOut:false,realPaymentsEnabled:false};
function fixture(){
 const entries=new Map(),calls=[];let actor=A,revision=0,reply={data:result},hook=()=>{},failSave=false,failRemove=false;
 const storage={async getItem(k){return entries.get(k)??null},async setItem(k,v){if(!failSave)entries.set(k,v)},async removeItem(k){if(failRemove)throw Error('storage failure');entries.delete(k)}};
 const client={auth:{async getSession(){return {data:{session:{user:{id:actor},access_token:'token'}}}}},rpc(name,args){calls.push({name,args});return {async abortSignal(){await hook();return reply}}}};
 const options={storage,client,isCurrentUser:id=>id===actor,getSessionRevision:()=>revision,timeoutMs:100};
 return {entries,calls,options,writer:()=>createReservationWriter({...options,enabled:true}),reply:r=>{reply=r},hook:f=>{hook=f},rotate:()=>{revision+=2},switch:()=>{actor=B;revision++},failSave:()=>{failSave=true},failRemove:()=>{failRemove=true}};
}
test('disabled writer never touches transport or storage',async()=>{
 const f=fixture(),w=createReservationWriter(f.options);
 await assert.rejects(w.create(A,3000,R),/DISABLED/);assert.equal(f.calls.length,0);assert.equal(f.entries.size,0);
});
test('persist before send; uncertain result survives restart and blocks another reference',async()=>{
 const f=fixture(),w=f.writer();
 f.hook(()=>assert.equal(f.entries.size,1));
 f.reply({error:{message:'network uncertainty'}});
 await assert.rejects(w.create(A,3000,R),/UNCONFIRMED/);
 const resumed=f.writer();assert.deepEqual(await resumed.getPending(A),{type:'create',id:R,amount:3000});
 await assert.rejects(resumed.create(A,3000,S),/PENDING_OTHER/);
 f.reply({data:result});
 assert.equal((await resumed.create(A,3000,R)).id,S);
 assert.equal(f.entries.size,0);assert.deepEqual(f.calls.map(x=>x.args.p_request),[R,R]);
});
test('failed persistence prevents any write; invalid amount fails closed',async()=>{
 const f=fixture();f.failSave();const w=f.writer();
 await assert.rejects(w.create(A,3000,R),/NOT_SAVED/);
 await assert.rejects(w.create(A,99,R),/INVALID/);assert.equal(f.calls.length,0);
});
test('session revision change discards response and retains reference',async()=>{
 const f=fixture();f.hook(f.rotate);const w=f.writer();
 await assert.rejects(w.create(A,3000,R),/SESSION_CHANGED/);
 assert.equal((await w.getPending(A)).id,R);
 f.switch();assert.equal(await w.getPending(B),null);
});
test('cancel response must match reservation and storage cleanup error is explicit',async()=>{
 const f=fixture(),w=f.writer();f.reply({data:{id:R,status:'cancelled',demoOnly:true,realPaymentsEnabled:false}});
 await assert.rejects(w.cancel(A,S),/no verificable/);
 assert.equal((await w.getPending(A)).id,S);
 f.failRemove();f.reply({data:{id:S,status:'cancelled',demoOnly:true,realPaymentsEnabled:false}});
 assert.deepEqual(await w.cancel(A,S),{id:S,status:'cancelled',cleanupPending:true});
});
test('double tap only sends one request',async()=>{
 const f=fixture(),w=f.writer();let release;
 f.hook(()=>new Promise(r=>{release=r}));
 const first=w.create(A,3000,R);
 await assert.rejects(w.create(A,3000,R),/WRITE_BUSY/);
 while(!release)await new Promise(r=>setImmediate(r));
 release();await first;assert.equal(f.calls.length,1);
});
test('separate writers sharing storage cannot race to replace a pending reference',async()=>{
 const f=fixture(),first=f.writer(),second=f.writer();let release;
 f.hook(()=>new Promise(r=>{release=r}));
 const pending=first.create(A,3000,R);
 try{
  await assert.rejects(second.create(A,3000,S),/WRITE_BUSY/);
  while(!release)await new Promise(r=>setImmediate(r));
  assert.equal((await second.getPending(A)).id,R);
 }finally{if(release)release();else f.hook(()=>{});await pending.catch(()=>{});}
 assert.deepEqual(f.calls.map(x=>x.args.p_request),[R]);
 assert.equal(await second.getPending(A),null);
});
test('timeout retains shared transport capacity and original reference across instances',async()=>{
 const f=fixture(),first=createReservationWriter({...f.options,enabled:true,timeoutMs:20}),second=f.writer();let release;
 f.hook(()=>new Promise(r=>{release=r}));
 try{
  await assert.rejects(first.create(A,3000,R),/QUOTE_TIMEOUT/);
  assert.equal(typeof release,'function');
  assert.equal((await second.getPending(A)).id,R);
  await assert.rejects(second.create(A,3000,S),/PENDING_OTHER/);
  await assert.rejects(second.create(A,3000,R),/QUOTE_BUSY/);
  assert.equal(f.calls.length,1);
 }finally{release?.();f.hook(()=>{});await new Promise(r=>setImmediate(r));}
 assert.equal((await second.create(A,3000,R)).id,S);
 assert.deepEqual(f.calls.map(x=>x.args.p_request),[R,R]);
});
