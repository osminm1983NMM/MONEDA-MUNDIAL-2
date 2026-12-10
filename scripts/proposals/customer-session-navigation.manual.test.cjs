'use strict';
// Prepared regression only; no real credentials or network. Run with explicit authorization.
const {test}=require('node:test'),a=require('node:assert/strict');
const {createCustomerSessionNavigation:create}=require('./customer-session-navigation.manual.cjs');
const result=(wallet='read_only')=>({environment:'sandbox',locale:'es',sessionState:'verified',services:{wallet,history:'read_only',remittances:'unavailable',digital_coin:'not_enrolled'}});
const fixture=()=>{const calls=[];const host=create({environment:'sandbox',verifySession:(session,signal)=>new Promise((resolve,reject)=>calls.push({session,signal,resolve,reject}))});return {host,calls};};
test('replacement hides old navigation immediately; only latest verification can publish',async()=>{
 const {host,calls}=fixture();const first=host.replaceSession('synthetic-A');a.equal(host.current().sessionState,'verifying');
 const second=host.replaceSession('synthetic-B');a.equal(calls[0].signal.aborted,true);
 calls[1].resolve(result('not_enrolled'));await second;const snapshot=host.current();a.equal(snapshot.sessionState,'verified');a.equal(host.canOpenReadOnlyView(snapshot,'wallet'),false);
 calls[0].resolve(result());await first;a.equal(host.current(),snapshot);a.equal(host.canOpenReadOnlyView(snapshot,'history'),true);
 a.ok(!JSON.stringify(snapshot).includes('synthetic-B'));
});
test('logout and invalidation fence obsolete verification and obsolete UI presses',async()=>{
 const {host,calls}=fixture();const p=host.replaceSession('synthetic-A');calls[0].resolve(result());await p;
 const old=host.current();a.equal(host.canOpenReadOnlyView(old,'wallet'),true);
 const q=host.replaceSession('synthetic-A');a.equal(host.canOpenReadOnlyView(old,'wallet'),false);host.signOut();a.equal(calls[1].signal.aborted,true);
 calls[1].resolve(result());await q;a.equal(host.current().sessionState,'signed_out');a.equal(host.current().services.length,0);
 const r=host.replaceSession('synthetic-B');host.invalidate();calls[2].resolve(result());await r;a.equal(host.current().sessionState,'locked');
});
test('verifier errors, wrong environment and malformed credentials fail closed',async()=>{
 const {host,calls}=fixture();const p=host.replaceSession('synthetic-A');calls[0].reject(Error('network'));await p;a.equal(host.current().sessionState,'locked');
 const q=host.replaceSession('synthetic-A');calls[1].resolve({...result(),environment:'production'});await q;a.equal(host.current().sessionState,'locked');
 await host.replaceSession('bad credential');a.equal(calls.length,2);a.equal(host.current().services.length,0);
 await host.replaceSession(null);a.equal(host.current().sessionState,'signed_out');
});
test('dispose prevents future work and delayed responses',async()=>{
 const {host,calls}=fixture();const p=host.replaceSession('synthetic-A');host.dispose();a.equal(calls[0].signal.aborted,true);
 calls[0].resolve(result());await p;await host.replaceSession('synthetic-B');
 a.equal(calls.length,1);a.equal(host.current().sessionState,'signed_out');a.equal(host.canOpenReadOnlyView(host.current(),'history'),false);
});
