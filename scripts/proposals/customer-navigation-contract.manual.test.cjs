'use strict';
// Prepared only; run explicitly in an isolated checkout when authorized.
const {test}=require('node:test');
const a=require('node:assert/strict');
const {projectCustomerNavigation:p,SERVICE_IDS}=require('./customer-navigation-contract.manual.cjs');
const base=()=>({environment:'sandbox',locale:'es',sessionState:'verified',services:{wallet:'read_only',history:'read_only',remittances:'unavailable',digital_coin:'not_enrolled'}});
test('one navigation surface; never authorizes money or carries balances',()=>{
 const x=p(base());a.equal(x.sessionState,'verified');a.deepEqual(x.services.map(s=>s.id),SERVICE_IDS);
 a.deepEqual(x.services.map(s=>s.canOpenReadOnlyView),[true,true,false,false]);
 a.equal(x.realPaymentsEnabled,false);a.ok(x.services.every(s=>s.canMoveFunds===false));
 a.ok(Object.isFrozen(x)&&Object.isFrozen(x.services)&&x.services.every(Object.isFrozen));
});
test('signed out, verifying or locked session has no visible services',()=>{
 for(const sessionState of ['signed_out','verifying','locked']){const x=p({...base(),sessionState});a.equal(x.sessionState,sessionState);a.equal(x.services.length,0);}
});
test('production and unexpected permissions or fields are rejected',()=>{
 const x=base();for(const input of [null,{...x,environment:'production'},{...x,realPaymentsEnabled:true},{...x,services:{...x.services,wallet:'write'}},{...x,services:{...x.services,admin:'read_only'}},{...x,services:{wallet:'read_only'}},{...x,sessionState:'unknown'},{...x,locale:'fr'}]){
 const y=p(input);a.equal(y.sessionState,'locked');a.equal(y.services.length,0);a.equal(y.realPaymentsEnabled,false);
 }
});
test('rejects accessor inputs without evaluating getters',()=>{
 const x=base();let invoked=false;Object.defineProperty(x.services,'wallet',{enumerable:true,get(){invoked=true;return 'read_only';}});
 a.equal(p(x).sessionState,'locked');a.equal(invoked,false);
});
test('English display is supported without changing service access',()=>{
 const x=p({...base(),locale:'en'});a.equal(x.services[0].label,'Wallet');a.equal(x.services[2].canOpenReadOnlyView,false);
});
