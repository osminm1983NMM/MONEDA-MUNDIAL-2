'use strict';
const {test}=require('node:test');
const a=require('node:assert/strict');
const {createLedgerPortfolioService}=require('../../financial-sandbox/digital-coin-portfolio-service.cjs');
const {createPortfolioHttp}=require('../../financial-sandbox/digital-coin-portfolio-http.cjs');
const quote={owner:'alice',quoteId:'q1',direction:'digital_to_coin',digitalMinor:'10',coinMinor:'20',state:'quoted',expiresAt:100};
function fixture(quotes){
 let reads=0;
 const projection={mode:'sandbox',digital:{mode:'sandbox',accounts:[{owner:'alice',available:'10',reserved:'2'},{owner:'bob',available:'90',reserved:'0'}],redemptions:[]},coin:{mode:'sandbox',asset:'COIN_TEST',accounts:[]},quotes};
 const ledger={reconciliationSnapshot(){reads++;return {manifest:{format:'synthetic-digital-coin-manifest-v1'},projection};}};
 const service=createLedgerPortfolioService({environment:'sandbox',ledger,verifySession:async token=>['alice','bob'].includes(token)?{environment:'sandbox',actor:token}:null});
 const http=createPortfolioHttp({environment:'sandbox',service});
 const request=token=>http(new Request('https://sandbox.invalid/v1/sandbox/wallet/portfolio',{headers:{authorization:'Bearer '+token}}));
 return {request,reads:()=>reads};
}
test('valid owner receives only their wallet and conversion through HTTP',async()=>{
 const f=fixture([quote,{...quote,owner:'bob',quoteId:'q2'}]);
 const r=await f.request('alice');a.equal(r.status,200);a.equal(r.headers.get('cache-control'),'no-store');
 const x=await r.json();a.equal(x.assets[0].totalMinor,'12');a.deepEqual(x.conversions.map(q=>q.quoteId),['q1']);a.equal('owner' in x.conversions[0],false);
});
for(const [name,quotes] of [['duplicate',[quote,{...quote}]],['zero Digital',[{...quote,digitalMinor:'0'}]],['zero Coin',[{...quote,coinMinor:'0'}]]])test(name+' is blocked at the HTTP boundary without leaking details',async()=>{
 const r=await fixture(quotes).request('alice');a.equal(r.status,503);a.deepEqual(await r.json(),{mode:'sandbox',error:'UNAVAILABLE'});
});
test('malformed Alice record does not expose it or block Bob',async()=>{
 const r=await fixture([{...quote,coinMinor:'0'}]).request('bob');a.equal(r.status,200);const x=await r.json();a.equal(x.assets[0].totalMinor,'90');a.deepEqual(x.conversions,[]);
});
test('unverified token is denied without accessing the ledger',async()=>{
 const f=fixture([quote]);const r=await f.request('invalid');a.equal(r.status,401);a.equal(f.reads(),0);
});
