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
