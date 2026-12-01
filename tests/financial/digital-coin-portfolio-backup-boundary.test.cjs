'use strict';
const {test}=require('node:test');
const a=require('node:assert/strict');
const fs=require('node:fs');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const {openDigitalCoinLedger:open,verifyDigitalCoinBackup:verify}=require('../../financial-sandbox/digital-coin-ledger.cjs');
const {readDigitalCoinPortfolio:read}=require('../../financial-sandbox/digital-coin-portfolio.cjs');
const seed={capMinor:'1000',digitalEvents:[{eventId:'f',kind:'reserve_confirmed',amountMinor:'1000',asset:'USD',purpose:'digital_reserve'},{eventId:'i',kind:'issue_confirmed',owner:'alice',amountMinor:'1000'}],coinEvents:[{eventId:'m',kind:'mint_confirmed',amountMinor:'1000'}]};
const events=[{eventId:'q',kind:'quote_created',at:10,quoteId:'q',owner:'alice',direction:'digital_to_coin',digitalMinor:'50',coinMinor:'75',expiresAt:110},{eventId:'a',kind:'quote_accepted',at:11,quoteId:'q',owner:'alice'},{eventId:'s',kind:'swap_confirmed',at:12,quoteId:'q'}];
const portfolio=ledger=>read({environment:'sandbox',ledger,verifiedActor:'alice'});
function fixture(fn){
 const dir=fs.mkdtempSync(join(tmpdir(),'mwd-recovery-'));
 let ledger;
 try{ledger=open({environment:'sandbox',path:join(dir,'source.sqlite'),initialize:true,seed});fn(ledger,join(dir,'backup.sqlite'));}
 finally{ledger?.close();fs.rmSync(dir,{recursive:true,force:true});}
}
test('local SQLite backup reopens with the same manifest, balances and conversion history',()=>fixture((ledger,path)=>{
 ledger.appendBatch(events);const expected=ledger.manifest(),before=portfolio(ledger);
 a.deepEqual(ledger.backup(path),expected);a.deepEqual(verify({environment:'sandbox',path,expected}),expected);
 const restored=open({environment:'sandbox',path});
 try{a.deepEqual(restored.manifest(),expected);a.deepEqual(portfolio(restored),before);a.equal(portfolio(restored).assets[0].availableMinor,'950');a.equal(portfolio(restored).assets[1].availableMinor,'75');a.equal(restored.appendBatch(events).status,'duplicate');a.deepEqual(restored.manifest(),expected);}
 finally{restored.close();}
}));
test('backup rejects an incorrect manifest and remains unchanged by later source events',()=>fixture((ledger,path)=>{
 const expected=ledger.backup(path);ledger.appendBatch(events);
 a.notEqual(ledger.manifest().sha256,expected.sha256);
 a.throws(()=>verify({environment:'sandbox',path,expected:ledger.manifest()}),/BACKUP_MISMATCH/);
 a.deepEqual(verify({environment:'sandbox',path,expected}),expected);
}));
test('existing backup cannot be overwritten by a later export',()=>fixture((ledger,path)=>{
 const expected=ledger.backup(path);ledger.appendBatch(events);
 a.throws(()=>ledger.backup(path),{code:'EEXIST'});
 a.deepEqual(verify({environment:'sandbox',path,expected}),expected);
}));
