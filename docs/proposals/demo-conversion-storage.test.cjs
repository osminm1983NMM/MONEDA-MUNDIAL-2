'use strict';
// DRAFT: no tests have been executed. Pure synthetic storage only.
// After explicit authorization: node --test docs/proposals/demo-conversion-storage.test.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const base=fs.readFileSync(path.join(__dirname,'../../App.js'),'utf8');
const patch=fs.readFileSync(path.join(__dirname,'demo-conversion-integrated-client.patch'),'utf8');
const hunk=patch.split(/^@@ .* @@$/m)[1];
const extract=prefix=>hunk.split('\n').filter(l=>l.startsWith(prefix)).map(l=>l.slice(1)).join('\n');
const old=extract('-'),updated=extract('+');
const start=base.indexOf('function createPendingStorage(nativeStorage) {');
const end=base.indexOf('const AsyncStorage = createPendingStorage(NativeAsyncStorage);',start);
assert.ok(start>=0&&end>start);
const source=base.slice(start,end);
assert.ok(old&&source.includes(old)&&source.indexOf(old)===source.lastIndexOf(old));
const create=new Function(source.replace(old,updated)+'\nreturn createPendingStorage;')();
const A='mwd:pending-swap:fixture-A',B='mwd:pending-swap:fixture-B';
function fixture(){
 const map=new Map(),calls=[];
 const native={
  async getItem(k){calls.push(['get',k]);return map.get(k)??null;},
  async setItem(k,v){calls.push(['set',k,v]);map.set(k,v);},
  async removeItem(k){calls.push(['remove',k]);map.delete(k);}
 };
 return {map,calls,native,storage:create(native)};
}
function gate(){let resolve;const promise=new Promise(r=>{resolve=r});return {promise,resolve};}
test('same-key competing reference creations serialize; first wins',async()=>{
 const f=fixture();
 const result=await Promise.all([f.storage.compareAndSet(A,null,'first',()=>true),f.storage.compareAndSet(A,null,'second',()=>true)]);
 assert.deepEqual(result,[true,false]);assert.equal(f.map.get(A),'first');
});
test('queued stale removal cannot delete newer reference',async()=>{
 const f=fixture();f.map.set(A,'old');
 const write=f.storage.compareAndSet(A,'old','new',()=>true);
 const remove=f.storage.compareAndRemove(A,'old',()=>true);
 assert.deepEqual(await Promise.all([write,remove]),[true,false]);assert.equal(f.map.get(A),'new');
});
test('session invalidated during read prevents mutation',async()=>{
 const f=fixture();f.map.set(A,'old');
 const entered=gate(),release=gate();let active=true;
 f.native.getItem=async k=>{entered.resolve();await release.promise;return f.map.get(k)??null;};
 const result=f.storage.compareAndRemove(A,'old',()=>active);
 await entered.promise;active=false;release.resolve();
 assert.equal(await result,false);assert.equal(f.map.get(A),'old');
 assert.equal(f.calls.some(c=>c[0]==='remove'),false);
});
test('invalid queued operation is rejected without native read',async()=>{
 const f=fixture();f.map.set(A,'old');
 assert.equal(await f.storage.compareAndRemove(A,'old',()=>false),false);
 assert.deepEqual(f.calls,[]);
});
test('different accounts have independent storage queues',async()=>{
 const f=fixture();const entered=gate(),release=gate();
 f.native.getItem=async k=>{if(k===A){entered.resolve();await release.promise;}return f.map.get(k)??null;};
 const one=f.storage.compareAndSet(A,null,'a',()=>true);
 await entered.promise;
 try{assert.equal(await f.storage.compareAndSet(B,null,'b',()=>true),true);assert.equal(f.map.get(B),'b');}
 finally{release.resolve();}
 assert.equal(await one,true);assert.equal(f.map.get(A),'a');
});
test('failed native write does not poison subsequent queue operations',async()=>{
 const f=fixture();const original=f.native.setItem;let fail=true;
 f.native.setItem=async(k,v)=>{if(fail){fail=false;throw Error('synthetic failure');}return original(k,v);};
 await assert.rejects(f.storage.compareAndSet(A,null,'first',()=>true),/synthetic failure/);
 assert.equal(await f.storage.compareAndSet(A,null,'second',()=>true),true);
 assert.equal(f.map.get(A),'second');
});
// Scope: a single JS process and wrapper instance. Native writes already
// dispatched cannot be cancelled by session invalidation. A queued newer
// operation must observe their result; no claim of cross-device atomicity.
// A failed or interrupted native write may have committed: recovery must
// reread storage before any further financial RPC.
