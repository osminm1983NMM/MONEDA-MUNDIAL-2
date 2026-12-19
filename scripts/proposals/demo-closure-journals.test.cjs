// Manual isolated regression: node --test scripts/proposals/demo-closure-journals.test.cjs
// Synthetic in-memory fixtures only. No network, database, APK or real accounts.
const test=require('node:test');
const assert=require('node:assert/strict');
const {createAuthStorage,createMemoryAuthStorage}=require('../../auth-storage');
const {createConversionJournal}=require('../../conversion-journal');
const {createPickupJournal,matchesPickup}=require('../../pickup-journal');
const A='11111111-1111-4111-8111-111111111111';
const B='22222222-2222-4222-8222-222222222222';
const ID='33333333-3333-4333-8333-333333333333';
const OTHER='44444444-4444-4444-8444-444444444444';
const ORDER='55555555-5555-4555-8555-555555555555';
const authKey='sb-synthetic-auth-token';
function fixture(){
 const records=new Map(),old=new Map();
 const secure={WHEN_UNLOCKED_THIS_DEVICE_ONLY:1,isAvailableAsync:async()=>true,
 getItemAsync:async k=>records.get(k)??null,setItemAsync:async(k,v)=>{records.set(k,v);},
 deleteItemAsync:async k=>{records.delete(k);}};
 const legacy={getItem:async k=>old.get(k)??null,getAllKeys:async()=>[...old.keys()],
 removeItem:async k=>{old.delete(k);}};
 return {secure,legacy,records,old};
}
const quote={quoteId:ID,fromAsset:'COIN',toAsset:'STABLE',amountInMicro:1000000,
 amountOutMicro:2000000,feeOutMicro:10000,grossOutMicro:2010000,
 expiresAt:'2027-01-01T00:00:00Z',provider:'synthetic_sandbox',status:'quoted',
 realPaymentsEnabled:false,priceIsReal:false};
const terminal={...quote,status:'executed',mode:'sandbox_only',conversionId:OTHER};
const pickup={v:1,actor:A,id:ID,cents:1000,country:'HN'};
const response={status:'created',orderId:ORDER,amountCents:1000,destinationCountry:'HN',
 realPaymentsEnabled:false,isFunded:false,canPayOut:false};
const orders=[{orderId:ORDER,amountCents:1000,destinationCountry:'HN'}];
test('encrypted auth purges only its own legacy namespace and retains journal keys',async()=>{
 const {secure,legacy,old}=fixture();
 old.set(authKey,'old token');old.set(authKey+'-code-verifier','old verifier');
 old.set('mwd_pending_pickup:'+A,'reference');old.set('sb-other-auth-token','other');
 const store=createAuthStorage(secure,legacy,authKey);
 assert.equal(await store.getItem(authKey),null);
 assert.equal(old.has(authKey),false);assert.equal(old.has(authKey+'-code-verifier'),false);
 assert.equal(old.size,2);
 await store.setItem(authKey,'synthetic session');
 assert.equal(await store.getItem(authKey),'synthetic session');
 await store.removeItem(authKey);assert.equal(await store.getItem(authKey),null);
});
test('auth interrupted slot write preserves previous committed session',async()=>{
 const {secure,legacy}=fixture();const store=createAuthStorage(secure,legacy,authKey);
 await store.setItem(authKey,'previous');
 const write=secure.setItemAsync;
 secure.setItemAsync=async(k,v)=>{if(k.endsWith('.1.0'))throw Error('interrupted');return write(k,v);};
 await assert.rejects(store.setItem(authKey,'next'),/interrupted/);
 assert.equal(await store.getItem(authKey),'previous');
});
test('auth web storage is volatile between instances',async()=>{
 const a=createMemoryAuthStorage(),b=createMemoryAuthStorage();
 await a.setItem(authKey,'synthetic');assert.equal(await b.getItem(authKey),null);
});
test('conversion reference survives restart and cannot be overwritten or read as another actor',async()=>{
 const {secure,legacy}=fixture();const j=createConversionJournal(secure,legacy);
 await j.save(A,quote);assert.deepEqual((await createConversionJournal(secure,legacy).read(A)).quote,quote);
 assert.equal(await j.read(B),null);
 await assert.rejects(j.save(A,{...quote,quoteId:OTHER}),/CONVERSION_REFERENCE_CONFLICT/);
});
test('conversion reference clears only with matching terminal evidence',async()=>{
 const {secure,legacy}=fixture();const j=createConversionJournal(secure,legacy);
 await j.save(A,quote);
 for(const patch of [{quoteId:OTHER},{status:'quoted',conversionId:null},{amountOutMicro:1},{realPaymentsEnabled:true}]){
  await assert.rejects(j.clearTerminal(A,quote,{...terminal,...patch}),/CONVERSION_TERMINAL_STATE_UNVERIFIED/);
  assert.ok(await j.read(A));
 }
 await j.clearTerminal(A,quote,terminal);assert.equal(await j.read(A),null);
});
test('conversion and pickup legacy references block new operations without deletion',async()=>{
 const {secure,legacy,old}=fixture();
 old.set('mwd:pending-swap:'+A,'legacy swap');old.set('mwd_pending_pickup:'+A,'legacy pickup');
 await assert.rejects(createConversionJournal(secure,legacy).save(A,quote),/CONVERSION_LEGACY_REFERENCE_REVIEW_REQUIRED/);
 await assert.rejects(createPickupJournal(secure,legacy).save(A,pickup),/PICKUP_LEGACY_REFERENCE_REVIEW_REQUIRED/);
 assert.equal(old.size,2);
});
test('pickup repeated request is durable and distinct request is rejected',async()=>{
 const {secure,legacy}=fixture();const j=createPickupJournal(secure,legacy);
 await j.save(A,pickup);assert.deepEqual(await j.save(A,pickup),pickup);
 assert.deepEqual(await createPickupJournal(secure,legacy).read(A),pickup);
 assert.equal(await j.read(B),null);
 await assert.rejects(j.save(A,{...pickup,id:OTHER}),/PICKUP_REFERENCE_CONFLICT/);
});
test('pickup confirmation requires matching order, amount and destination',async()=>{
 assert.equal(matchesPickup(pickup,response,orders),true);
 assert.equal(matchesPickup(pickup,{...response,realPaymentsEnabled:true},orders),false);
 assert.equal(matchesPickup(pickup,response,[{...orders[0],amountCents:999}]),false);
 assert.equal(matchesPickup(pickup,response,[...orders,...orders]),false);
 assert.equal(matchesPickup(pickup,response,[]),false);
});
test('pickup reference retained until own order evidence is validated',async()=>{
 const {secure,legacy}=fixture();const j=createPickupJournal(secure,legacy);
 await j.save(A,pickup);
 await assert.rejects(j.clearConfirmed(A,pickup,response,[]),/PICKUP_CONFIRMATION_UNVERIFIED/);
 assert.deepEqual(await j.read(A),pickup);
 await j.clearConfirmed(A,pickup,response,orders);assert.equal(await j.read(A),null);
});
