const test=require('node:test');
const assert=require('node:assert/strict');
const {createReservationReader}=require('../../reservation-reader');
const wallet={demoOnly:true,realPaymentsEnabled:false,currency:'MWD',total_cents:10000,reserved_cents:3000,available_cents:7000};
function fixture(){
 let active='A',token='token-a',calls=[],response={data:wallet,error:null},beforeReturn=()=>{};
 const client={auth:{getSession:async()=>({data:{session:{user:{id:active},access_token:token}},error:null})},
 rpc(name,args){calls.push({name,args});return {async abortSignal(){beforeReturn();return response;}};}};
 return {client,calls,isCurrentUser:id=>id===active,change:()=>{active='B';token='token-b';},rotate:()=>{token='new-token';},onReturn:fn=>{beforeReturn=fn;},setResponse:x=>{response=x;}};
}
const reader=(f,enabled=true)=>createReservationReader({...f,enabled,timeoutMs:200});
test('disabled by default makes no requests',async()=>{
 const f=fixture();const r=createReservationReader(f);
 await assert.rejects(r.wallet('A'),/RESERVATIONS_DISABLED/);assert.equal(f.calls.length,0);
});
test('wallet and paginated list use only read RPCs',async()=>{
 const f=fixture(),r=reader(f);
 assert.equal((await r.wallet('A')).available,7000);
 f.setResponse({data:{demoOnly:true,realPaymentsEnabled:false,items:[]},error:null});
 assert.deepEqual(await r.list('A',{limit:10}),[]);
 assert.deepEqual(f.calls,[{name:'mwd_demo_reservation_wallet_v1',args:{}},{name:'mwd_demo_reservation_list_v1',args:{p_limit:10,p_before_at:null,p_before_id:null}}]);
});
test('account switches before and during request reject results',async()=>{
 const f=fixture(),r=reader(f);
 await assert.rejects(r.wallet('B'),/SESSION_CHANGED/);assert.equal(f.calls.length,0);
 f.onReturn(f.change);await assert.rejects(r.wallet('A'),/SESSION_CHANGED/);
});
test('token change rejects stale result',async()=>{
 const f=fixture();f.onReturn(f.rotate);
 await assert.rejects(reader(f).wallet('A'),/SESSION_CHANGED/);
});
test('network error and malformed response fail closed',async()=>{
 const f=fixture(),r=reader(f);
 f.setResponse({error:{message:'server detail'},data:null});
 await assert.rejects(r.wallet('A'),/READ_FAILED/);
 f.setResponse({data:{...wallet,available_cents:0}});
 await assert.rejects(r.wallet('A'),/no verificable/);
});
test('aborted read makes no calls',async()=>{
 const f=fixture(),r=reader(f),controller=new AbortController();controller.abort();
 await assert.rejects(r.wallet('A',controller.signal),/CANCELLED/);assert.equal(f.calls.length,0);
});

test('same user and token cannot revive a response from a previous session generation',async()=>{
 const f=fixture();let revision=0;
 const r=createReservationReader({...f,enabled:true,timeoutMs:200,getSessionRevision:()=>revision});
 f.onReturn(()=>{revision+=2;});
 await assert.rejects(r.wallet('A'),/SESSION_CHANGED/);
 f.onReturn(()=>{});
 assert.equal((await r.wallet('A')).available,7000);
});

const flags={demoOnly:true,realPaymentsEnabled:false};
const rows=(count,status='held')=>Array.from({length:count},(_,i)=>({id:'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),currency_code:'MWD',amount_cents:100,status,created_at:'2026-11-28T10:00:00Z',expires_at:'2026-11-29T10:00:00Z',released_at:status==='held'?null:'2026-11-29T10:00:00Z'}));
function snapshotFixture(reserved,items){
 let rev=0;const calls=[];
 const client={auth:{getSession:async()=>({data:{session:{user:{id:'A'},access_token:'token'}}})},rpc(name){calls.push(name);return {async abortSignal(){return {data:name.endsWith('wallet_v1')?{...wallet,reserved_cents:reserved,available_cents:10000-reserved}:{...flags,items}};}};}};
 return {calls,change:()=>rev++,reader:createReservationReader({client,enabled:true,isCurrentUser:id=>id==='A',getSessionRevision:()=>rev,timeoutMs:200})};
}
test('active reservations reconcile; cancelled and expired entries do not count',async()=>{
 const items=[...rows(2),{...rows(1,'cancelled')[0],id:'00000000-0000-4000-8000-000000000003'},{...rows(1,'expired')[0],id:'00000000-0000-4000-8000-000000000004'}];
 const f=snapshotFixture(200,items),result=await f.reader.snapshot('A');assert.equal(result.wallet.available,9800);assert.equal(result.items.length,4);assert.equal(f.calls.length,2);
});
test('short pages with missing or excessive held amounts fail closed',async()=>{
 for(const [reserved,items] of [[0,rows(1)],[200,rows(1)],[100,[]]])await assert.rejects(snapshotFixture(reserved,items).reader.snapshot('A'),/READ_CONFLICT/);
});
test('full page permits unlisted older holds but not excess visible holds',async()=>{
 assert.equal((await snapshotFixture(6000,rows(50)).reader.snapshot('A')).items.length,50);
 await assert.rejects(snapshotFixture(4900,rows(50)).reader.snapshot('A'),/READ_CONFLICT/);
});
test('empty consistent snapshot and cancellation',async()=>{
 const f=snapshotFixture(0,[]);assert.deepEqual((await f.reader.snapshot('A')).items,[]);
 const c=new AbortController();c.abort();await assert.rejects(f.reader.snapshot('A',c.signal),/CANCELLED|SESSION_CHANGED/);
});

// A failed account verification followed by a fresh verification does not revive old reads.
test('privacy snapshot replacement rejects a delayed reservation response',async()=>{
 const f=fixture();let privacy={blocked:false};
 const r=createReservationReader({...f,enabled:true,timeoutMs:200,
  isCurrentUser:id=>f.isCurrentUser(id)&&!privacy.blocked,getPrivacySnapshot:()=>privacy});
 f.onReturn(()=>{privacy={blocked:true};privacy={blocked:false};});
 await assert.rejects(r.wallet('A'),/SESSION_CHANGED/);
 f.onReturn(()=>{});assert.equal((await r.wallet('A')).available,7000);
 privacy={blocked:true};const calls=f.calls.length;
 await assert.rejects(r.wallet('A'),/SESSION_CHANGED/);assert.equal(f.calls.length,calls);
});
