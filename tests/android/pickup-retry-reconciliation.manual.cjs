'use strict';
// Manual isolated source regression; no network, database, credentials or APK.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../../App.js'),'utf8');
const helpers=source.slice(source.indexOf('function isDefinitiveRpcRejection('),source.indexOf('const SWAP_UUID='));
const handlers=source.slice(source.indexOf('  async function recoverPendingPickup('),source.indexOf('  async function loadPickupOrders('));
assert.ok(helpers.includes('mayClearRejectedOperation')&&handlers.includes('compareAndRemove'));
const A='f1a00000-0000-4000-8000-000000000001';
const ID='20000000-0000-4000-8000-000000000001';
const ORDER='30000000-0000-4000-8000-000000000001';
function setup({previous=true,replaceBeforeSave=false,replaceBeforeClear=false,success=false,authError=false}={}){
 const pending={userId:A,cents:100,destinationCountry:'HN',id:ID,createdAt:'2026-12-16T00:00:00Z'};
 const key='synthetic-pickup',store=new Map(previous?[[key,JSON.stringify(pending)]]:[]);
 const replacement=JSON.stringify({...pending,id:ORDER});
 const calls=[],errors=[],results=[],removed=[],privacy={current:{blocked:false}},pendingRef={current:null};
 const noop=()=>{};
 const bindings={LIMIT_CENTS:100000000,userId:A,pickupBusyRef:{current:false},pickupPendingError:'',
 pickupAmount:'1.00',accountPrivacyRef:privacy,isCurrentUser:id=>id===A,pickupPendingRef:pendingRef,
 pendingPickup:null,setPickupBusy:noop,pendingPickupStorageKey:()=>key,setPickupPendingError:v=>errors.push(v),
 setPendingPickup:noop,setPickupAmount:noop,formatMWD:c=>(c/100).toFixed(2),setPickupResult:v=>results.push(v),
 uniqueRequestId:()=>ID,parsePendingPickup:JSON.parse,message:noop,
 AsyncStorage:{getItem:async k=>store.get(k)??null,
 compareAndSet:async(k,expected,v,active)=>{
  if(replaceBeforeSave)store.set(k,replacement);
  if(!active()||(store.get(k)??null)!==expected)return false;
  store.set(k,v);return true;
 },compareAndRemove:async(k,expected,active)=>{
  if(replaceBeforeClear)store.set(k,replacement);
  if(!active()||(store.get(k)??null)!==expected)return false;
  removed.push(k);store.delete(k);return true;
 }},
 supabase:{rpc:async(name,args)=>{
  calls.push({name,args});
  return success?{data:{status:'created',orderId:ORDER,realPaymentsEnabled:false,
   isFunded:false,canPayOut:false,amountCents:100,destinationCountry:'HN'}}:
   {error:{code:authError?'42501':'22023',message:authError?'Debes iniciar sesion':'Monto rechazado'},status:400};
 }}};
 const api=new Function(...Object.keys(bindings),helpers+'\n'+handlers+'\nreturn {recoverPendingPickup,createDemoPickup};')(...Object.values(bindings));
 return {...api,store,key,pending,replacement,calls,errors,results,removed,pendingRef};
}
test('retry rejection retains same Honduras request',async()=>{
 const h=setup();await h.createDemoPickup();
 assert.equal(h.calls[0].args.p_request_id,ID);
 assert.deepEqual(JSON.parse(h.store.get(h.key)),h.pending);assert.equal(h.removed.length,0);
});
test('competing reference prevents order creation',async()=>{
 const h=setup({previous:false,replaceBeforeSave:true});await h.createDemoPickup();
 assert.equal(h.calls.length,0);assert.equal(h.store.get(h.key),h.replacement);
});
test('confirmed order cannot delete a replacement reference',async()=>{
 const h=setup({success:true,replaceBeforeClear:true});await h.createDemoPickup();
 assert.equal(h.store.get(h.key),h.replacement);assert.equal(h.removed.length,0);
 assert.ok(h.errors.some(Boolean));assert.equal(h.results.filter(Boolean).length,0);
});
test('first authorization rejection preserves reference',async()=>{
 const h=setup({previous:false,authError:true});await h.createDemoPickup();
 assert.equal(h.calls.length,1);assert.equal(h.store.has(h.key),true);assert.equal(h.removed.length,0);
});
test('recovery clears stale memory only when storage is absent',async()=>{
 const h=setup({previous:false});h.pendingRef.current=h.pending;
 await h.recoverPendingPickup();assert.equal(h.pendingRef.current,null);assert.equal(h.calls.length,0);
});
