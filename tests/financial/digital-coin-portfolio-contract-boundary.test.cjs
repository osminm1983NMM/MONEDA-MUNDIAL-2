'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readDigitalCoinPortfolio:read}=require('../../financial-sandbox/digital-coin-portfolio.cjs');
const {validPortfolio}=require('../../financial-sandbox/digital-coin-portfolio-contract.cjs');
const quote={owner:'alice',quoteId:'q1',direction:'digital_to_coin',digitalMinor:'10',coinMinor:'20',state:'quoted',expiresAt:100};
function fixture(quotes){
 const projection={mode:'sandbox',digital:{mode:'sandbox',accounts:[],redemptions:[]},coin:{mode:'sandbox',asset:'COIN_TEST',accounts:[]},quotes};
 const ledger={reconciliationSnapshot:()=>({manifest:{format:'synthetic-digital-coin-manifest-v1'},projection})};
 return read({environment:'sandbox',ledger,verifiedActor:'alice'});
}
test('internal projection satisfies the shared transport contract',()=>assert.equal(validPortfolio(fixture([quote])),true));
test('duplicate own quote references fail closed',()=>assert.throws(()=>fixture([quote,{...quote}]),/INVALID_SNAPSHOT/));
test('zero digital amount fails closed',()=>assert.throws(()=>fixture([{...quote,digitalMinor:'0'}]),/INVALID_SNAPSHOT/));
test('zero coin amount fails closed',()=>assert.throws(()=>fixture([{...quote,coinMinor:'0'}]),/INVALID_SNAPSHOT/));
test('another owner quote is not exposed',()=>assert.deepEqual(fixture([{...quote,owner:'bob'}]).conversions,[]));

test('non-JSON own properties and custom prototypes fail closed',()=>{
 const mutations=[
  p=>Object.defineProperty(p,'private',{value:'fixture'}),
  p=>Object.defineProperty(p.assets[0],'toJSON',{value:()=>p.assets[0]}),
  p=>{p.conversions[Symbol('fixture')]=1;},
  p=>{p.assets.extra=true;},
  p=>{delete p.conversions[0];},
  p=>Object.setPrototypeOf(p.assets[0],{inherited:true}),
  p=>Object.setPrototypeOf(p.conversions,Object.create(Array.prototype))
 ];
 for(const mutate of mutations){const p=fixture([quote]);mutate(p);assert.equal(validPortfolio(p),false);}
});
test('accessors are rejected without invoking getters',()=>{
 let reads=0;
 for(const mutate of [
  p=>Object.defineProperty(p,'mode',{enumerable:true,get(){reads++;return 'sandbox';}}),
  p=>Object.defineProperty(p.assets[0],'availableMinor',{enumerable:true,get(){reads++;return '0';}}),
  p=>{const q=p.conversions[0];Object.defineProperty(p.conversions,'0',{enumerable:true,get(){reads++;return q;}});},
  p=>Object.defineProperty(p.conversions[0],'state',{enumerable:true,get(){reads++;return 'quoted';}})
 ]){const p=fixture([quote]);mutate(p);assert.equal(validPortfolio(p),false);}
 assert.equal(reads,0);
});
test('plain JSON and null-prototype records retain compatibility',()=>{
 const p=fixture([quote]);
 assert.equal(validPortfolio(JSON.parse(JSON.stringify(p))),true);
 Object.setPrototypeOf(p,null);Object.setPrototypeOf(p.assets[0],null);
 assert.equal(validPortfolio(p),true);
});
test('uninspectable objects fail closed instead of throwing',()=>{
 const r=Proxy.revocable(fixture([quote]),{});r.revoke();
 assert.equal(validPortfolio(r.proxy),false);
});
