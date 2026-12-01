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
