'use strict';
const {test}=require('node:test');
const a=require('node:assert/strict');
const fs=require('node:fs');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const {openDigitalCoinLedger:open,openDigitalCoinWalletSnapshot:openSnapshot}=require('../../financial-sandbox/digital-coin-ledger.cjs');
const {buildDigitalCoinQuote}=require('../../financial-sandbox/digital-coin-pricing.cjs');
const {readDigitalCoinPortfolio}=require('../../financial-sandbox/digital-coin-portfolio.cjs');
const seed={capMinor:'1000',digitalEvents:[{eventId:'f',kind:'reserve_confirmed',amountMinor:'1000',asset:'USD',purpose:'digital_reserve'},{eventId:'i',kind:'issue_confirmed',owner:'alice',amountMinor:'1000'}],coinEvents:[{eventId:'m',kind:'mint_confirmed',amountMinor:'1000'}]};
const price={mode:'sandbox',source:'synthetic-price-fixture',priceId:'p1',digitalMinor:'2',coinMinor:'3',observedAt:0,validUntil:100};
const request={eventId:'q',quoteId:'q',owner:'alice',direction:'digital_to_coin',inputMinor:'50',minimumOutputMinor:'75',ttlMs:50};
const q=buildDigitalCoinQuote({environment:'sandbox',price,request,now:10}).quoteEvent;
const events=[q,{eventId:'a',kind:'quote_accepted',at:11,quoteId:'q',owner:'alice'},{eventId:'s',kind:'swap_confirmed',at:12,quoteId:'q'}];
const report=(asset,source,reportId)=>({mode:'sandbox',cutId:'initial',scope:'all-test-accounts',source,reportId,asset,complete:true});
const evidence=ledger=>({cutId:'initial',internalSha256:ledger.manifest().sha256,reports:{reserve:{...report('USD','reserve-bank-fixture','r'),eligibleMinor:'1000'},digital:{...report('DIGITAL_TEST','digital-custody-fixture','d'),outstandingMinor:'1000',balances:[{owner:'alice',totalMinor:'1000'}]},coin:{...report('COIN_TEST','coin-custody-fixture','c'),outstandingMinor:'1000',balances:[{owner:'treasury',totalMinor:'1000'}]}},priceProofs:[{price,request}]});
function fixture(fn){const dir=fs.mkdtempSync(join(tmpdir(),'mwd-priced-'));let ledger;try{ledger=open({environment:'sandbox',path:join(dir,'source.sqlite'),initialize:true,seed,requireReconciliation:true,requireVerifiedPricing:true});fn(ledger,join(dir,'backup.sqlite'));}finally{ledger?.close();fs.rmSync(dir,{recursive:true,force:true});}}
const portfolio=ledger=>readDigitalCoinPortfolio({environment:'sandbox',ledger,verifiedActor:'alice'});
test('priced and reconciled conversion survives verified read-only backup',()=>fixture((ledger,path)=>{
 a.equal(ledger.reconciliationRequired(),true);a.equal(ledger.verifiedPricingRequired(),true);
 a.equal(ledger.appendBatch(events,evidence(ledger)).status,'applied');
 const manifest=ledger.manifest(),before=portfolio(ledger);
 a.equal(before.assets[0].availableMinor,'950');a.equal(before.assets[1].availableMinor,'75');
 a.deepEqual(ledger.auditReconciliation().receipts,[{startSequence:1,endSequence:3}]);
 a.deepEqual(ledger.backup(path),manifest);
 const snap=openSnapshot({environment:'sandbox',path,expected:manifest});
 try{a.deepEqual(portfolio(snap),before);a.deepEqual(snap.reconciliationSnapshot().manifest,manifest);a.equal(typeof snap.appendBatch,'undefined');}finally{snap.close();}
 a.equal(ledger.appendBatch(events).status,'duplicate');a.deepEqual(ledger.manifest(),manifest);
}));
test('wrong reconciliation, missing price proof and mismatched quote leave journal unchanged',()=>fixture((ledger)=>{
 const original=ledger.manifest();const e=evidence(ledger);
 a.throws(()=>ledger.appendBatch(events),/RECONCILIATION_REQUIRED/);
 a.throws(()=>ledger.appendBatch(events,{...e,reports:{...e.reports,reserve:{...e.reports.reserve,eligibleMinor:'999'}}}),/RECONCILIATION_DISCREPANCY/);
 a.throws(()=>ledger.appendBatch(events,{...e,priceProofs:[]}),/PRICE_PROOF_REQUIRED/);
 a.throws(()=>ledger.appendBatch(events,{...e,priceProofs:[{price:{...price,coinMinor:'4'},request}]}),/PRICE_QUOTE_MISMATCH/);
 a.deepEqual(ledger.manifest(),original);a.deepEqual(ledger.auditReconciliation().receipts,[]);a.equal(portfolio(ledger).assets[0].availableMinor,'1000');a.deepEqual(portfolio(ledger).conversions,[]);
}));
