'use strict';
const {test}=require('node:test');
const a=require('node:assert/strict');
const {createPortfolioClient}=require('../../financial-sandbox/digital-coin-portfolio-client.cjs');
const {createPortfolioHttp}=require('../../financial-sandbox/digital-coin-portfolio-http.cjs');
const {createLedgerPortfolioService}=require('../../financial-sandbox/digital-coin-portfolio-service.cjs');
const quote={owner:'alice',quoteId:'q1',direction:'digital_to_coin',digitalMinor:'10',coinMinor:'20',state:'quoted',expiresAt:100};
function fixture(quotes){
 let reads=0,revoked=false;
 const projection={mode:'sandbox',digital:{mode:'sandbox',accounts:[{owner:'alice',available:'10',reserved:'2'},{owner:'bob',available:'90',reserved:'0'}],redemptions:[]},coin:{mode:'sandbox',asset:'COIN_TEST',accounts:[]},quotes};
 const ledger={reconciliationSnapshot(){reads++;return {manifest:{format:'synthetic-digital-coin-manifest-v1'},projection};}};
 const service=createLedgerPortfolioService({environment:'sandbox',ledger,verifySession:async token=>!revoked&&['alice','bob'].includes(token)?{environment:'sandbox',actor:token}:null});
 const http=createPortfolioHttp({environment:'sandbox',service});
 const client=createPortfolioClient({environment:'sandbox',sandboxOrigin:'https://sandbox.invalid',fetchImpl:async(url,options)=>http(new Request(url,options))});
 return {client,reads:()=>reads,revoke:()=>{revoked=true;}};
}
test('client receives distinct portfolios from verified sessions',async()=>{
 const f=fixture([quote,{...quote,owner:'bob',quoteId:'q2'}]);
 const x=await f.client.read('alice'),y=await f.client.read('bob');
 a.equal(x.ok,true);a.equal(y.ok,true);a.equal(x.value.assets[0].totalMinor,'12');a.equal(y.value.assets[0].totalMinor,'90');
 a.deepEqual(x.value.conversions.map(q=>q.quoteId),['q1']);a.deepEqual(y.value.conversions.map(q=>q.quoteId),['q2']);
});
for(const [name,quotes] of [['duplicate',[quote,{...quote}]],['zero Digital',[{...quote,digitalMinor:'0'}]],['zero Coin',[{...quote,coinMinor:'0'}]]])test('client receives no portfolio for '+name,async()=>{
 const f=fixture(quotes);a.deepEqual(await f.client.read('alice'),{ok:false,code:'UNAVAILABLE'});
 const b=await f.client.read('bob');a.equal(b.ok,true);a.deepEqual(b.value.conversions,[]);
});
test('revoked session cannot reuse previously successful access',async()=>{
 const f=fixture([quote]);a.equal((await f.client.read('alice')).ok,true);f.revoke();
 a.deepEqual(await f.client.read('alice'),{ok:false,code:'AUTH_REQUIRED'});a.equal(f.reads(),1);
});
