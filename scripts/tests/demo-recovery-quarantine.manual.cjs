'use strict';
// Manual-only tests for the proposed recovery helper; no network, no device,
// no real credentials. Run explicitly with node --test on this file.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createRecoveryQuarantine}=require('../proposals/demo-recovery-quarantine.cjs');
const {createAuthStorage}=require('../../auth-storage.js');
const key='sb-synthetic-auth-token';
const markerKey=key+'-recovery-quarantine-v1';
function memory(){
 const entries=new Map();
 return {entries,async getItem(k){return entries.get(k)??null;},async setItem(k,v){entries.set(k,v);},async removeItem(k){entries.delete(k);}};
}
test('startup is blocked until successful marker read',async()=>{
 const store=memory();const q=createRecoveryQuarantine(store,key);
 assert.equal(q.isBlocked(),true);await q.restore();assert.equal(q.isBlocked(),false);
});
test('interrupted recovery persists across recreation and never stores a code',async()=>{
 const store=memory();const q=createRecoveryQuarantine(store,key);await q.restore();await q.begin();
 assert.equal(q.isBlocked(),true);assert.deepEqual([...store.entries],[[markerKey,'recovery-pending-v1']]);
 const restart=createRecoveryQuarantine(store,key);await restart.restore();assert.equal(restart.isBlocked(),true);
 await assert.rejects(restart.resolve(restart.currentRevision(),'password-updated'));
 assert.equal(restart.isBlocked(),true);
 await restart.resolve(restart.currentRevision(),'signed-out-no-session');assert.equal(restart.isBlocked(),false);
 const next=createRecoveryQuarantine(store,key);await next.restore();assert.equal(next.isBlocked(),false);
});
test('unknown marker blocks and storage read failure fails closed',async()=>{
 const store=memory();await store.setItem(markerKey,'unexpected');
 const q=createRecoveryQuarantine(store,key);await q.restore();assert.equal(q.isBlocked(),true);
 const failed=createRecoveryQuarantine({...store,async getItem(){throw Error('synthetic failure');}},key);
 await assert.rejects(failed.restore());assert.equal(failed.isBlocked(),true);
});
test('failed marker write prevents authorization of exchange',async()=>{
 const store=memory();const q=createRecoveryQuarantine({...store,async setItem(){throw Error('synthetic failure');}},key);
 await q.restore();await assert.rejects(q.begin());assert.equal(q.isBlocked(),true);
});
test('failed marker readback prevents authorization of exchange',async()=>{
 const store=memory();const q=createRecoveryQuarantine({...store,async getItem(){return null;}},key);
 await q.restore();await assert.rejects(q.begin());assert.equal(q.isBlocked(),true);
});
test('failed marker removal keeps current process blocked',async()=>{
 const store=memory();const q=createRecoveryQuarantine({...store,async removeItem(){throw Error('synthetic failure');}},key);
 await q.restore();const g=await q.begin();await assert.rejects(q.resolve(g,'signed-out-no-session'));assert.equal(q.isBlocked(),true);
});
test('stale generation cannot release newer quarantine',async()=>{
 const store=memory();const q=createRecoveryQuarantine(store,key);await q.restore();const first=await q.begin();const second=await q.begin();
 await assert.rejects(q.resolve(first,'signed-out-no-session'));assert.equal(q.isBlocked(),true);
 await q.resolve(second,'signed-out-no-session');assert.equal(q.isBlocked(),false);
});
test('queued resolution cannot unblock a subsequently started recovery',async()=>{
 const store=memory();const q=createRecoveryQuarantine(store,key);await q.restore();const first=await q.begin();
 const resolution=q.resolve(first,'signed-out-no-session');const second=q.begin();
 await assert.rejects(resolution);await second;assert.equal(q.isBlocked(),true);
 assert.equal(await store.getItem(markerKey),'recovery-pending-v1');
});
test('existing encrypted adapter keeps recovery marker separate from session and pending operations',async()=>{
 const encrypted=new Map();const legacy=memory();
 await legacy.setItem('mwd_pending_operation:synthetic','pending-reference');
 const secure={async getItemAsync(k){return encrypted.get(k)??null;},async setItemAsync(k,v){encrypted.set(k,v);},async deleteItemAsync(k){encrypted.delete(k);}};
 const make=()=>createAuthStorage(secure,{...legacy,async getAllKeys(){return [...legacy.entries.keys()];}},key);
 const storage=make();await storage.setItem(key,'synthetic-session');const q=createRecoveryQuarantine(storage,key);
 await q.restore();await q.begin();
 assert.equal(await storage.getItem(key),'synthetic-session');
 assert.equal(await legacy.getItem('mwd_pending_operation:synthetic'),'pending-reference');
 const restart=createRecoveryQuarantine(make(),key);await restart.restore();assert.equal(restart.isBlocked(),true);
 // Simulate confirmed signout; the helper is not an Auth API and does not sign out.
 await storage.removeItem(key);
 await restart.resolve(restart.currentRevision(),'signed-out-no-session');
 assert.equal(await storage.getItem(key),null);
 assert.equal(await legacy.getItem('mwd_pending_operation:synthetic'),'pending-reference');
});
