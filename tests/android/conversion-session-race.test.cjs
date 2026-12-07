const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=fs.readFileSync('App.js','utf8');
const helpers=source.slice(source.indexOf('const SWAP_UUID='),source.indexOf('function uniqueRequestId() {'))+source.slice(source.indexOf('function beginSwapBusy()'),source.indexOf('useEffect(() =>',source.indexOf('function beginSwapBusy()')));
const handlers=source.slice(source.indexOf('async function loadSwapWallet()'),source.indexOf('async function recoverPendingPickup('));
const A='00000000-0000-4000-8000-000000000001',B='00000000-0000-4000-8000-000000000002';
const Q='12345678-1234-4234-8234-123456789abc',C='469bea32-c0b9-43bd-b2e4-cadcaf0a3883';
const q={quoteId:Q,status:'quoted',provider:'synthetic_sandbox',fromAsset:'COIN',toAsset:'STABLE',amountInMicro:1000000,grossOutMicro:2000000,feeOutMicro:100000,amountOutMicro:1900000,stablePerCoin:2,expiresAt:'2026-01-01T00:00:00Z',realPaymentsEnabled:false,priceIsReal:false};
const response=(status,quote=q)=>({mode:'sandbox_only',realPaymentsEnabled:false,status,quoteId:quote.quoteId,fromAsset:quote.fromAsset,toAsset:quote.toAsset,amountInMicro:quote.amountInMicro,amountOutMicro:quote.amountOutMicro,feeOutMicro:quote.feeOutMicro,conversionId:['executed','ok'].includes(status)?C:null});

const q2={...q,quoteId:'469bea32-c0b9-43bd-b2e4-cadcaf0a3884'};
const tick=()=>new Promise(r=>setImmediate(r));
function harness(){
 let actor=A,saved=null;
 const token={current:null},quote={current:q},calls=[],alerts=[],wallets=[],quotes=[],removed=[],busy=[],privacy={current:{blocked:false}};
 const storage={getItem:async()=>saved,compareAndSet:async(k,e,v,active)=>{if(!active()||saved!==e)return false;saved=v;return true;},compareAndRemove:async(k,e,active)=>{if(!active()||saved!==e)return false;removed.push(k);saved=null;return true;}};
 const api=new Function('userId','isCurrentUser','swapBusyTokenRef','setSwapBusy','swapQuoteRef','setSwapQuote','setSwapWallet','setSwapAmount','swapBusy','swapAmount','swapFrom','uniqueRequestId','supabase','AsyncStorage','message','accountPrivacyRef','setSwapFrom','swapWallet','microDisplay',helpers+handlers+';return {loadSwapWallet,requestSwapQuote,confirmSwap};')(A,id=>id===actor,token,v=>busy.push(v),quote,v=>quotes.push(v),v=>wallets.push(v),()=>{},false,'1','COIN',()=>q2.quoteId,{rpc:(name,args)=>new Promise(resolve=>calls.push({name,args,resolve}))},storage,(...v)=>alerts.push(v),privacy,()=>{},{},v=>String(v/1000000));
 return {...api,calls,alerts,wallets,quotes,removed,busy,token,quote,saved:()=>saved,cycle:()=>{actor=B;token.current=null;quote.current=null;privacy.current={blocked:false};actor=A;}};
}
test('A-B-A obsolete wallet response cannot replace newer wallet or unlock',async()=>{
 const h=harness(),old=h.loadSwapWallet();h.cycle();const fresh=h.loadSwapWallet();
 h.calls[0].resolve({data:{balance:'old'}});await old;
 assert.deepEqual(h.wallets,[null,null]);assert.ok(h.token.current);
 h.calls[1].resolve({data:{balance:'new'}});await fresh;
 assert.deepEqual(h.wallets,[null,null,{balance:'new'}]);assert.equal(h.token.current,null);
});
test('A-B-A obsolete quote response cannot replace new quote or unlock',async()=>{
 const h=harness(),old=h.requestSwapQuote();await tick();h.cycle();const fresh=h.requestSwapQuote();await tick();
 h.calls[0].resolve({data:q});await old;
 assert.equal(h.quote.current,null);assert.ok(h.token.current);
 h.calls[1].resolve({data:q2});await fresh;
 assert.equal(h.quote.current.quoteId,q2.quoteId);assert.equal(h.token.current,null);
});
test('A-B-A obsolete conversion success preserves reference for current recovery',async()=>{
 const h=harness(),old=h.confirmSwap(Q);await tick();
 assert.equal(h.calls[0].name,'mwd_conversion_reconcile_demo');
 h.calls[0].resolve({data:response('quoted')});await tick();
 assert.equal(h.calls[1].name,'mwd_conversion_confirm_demo');h.cycle();
 h.calls[1].resolve({data:response('ok')});await old;
 assert.equal(h.removed.length,0);assert.ok(h.saved());assert.equal(h.quote.current,null);
 const fresh=h.requestSwapQuote(true);await tick();
 assert.equal(h.calls[2].name,'mwd_conversion_reconcile_demo');
 h.calls[2].resolve({data:response('executed')});await fresh;
 assert.equal(h.removed.length,1);assert.equal(h.saved(),null);
 assert.equal(h.calls.filter(c=>c.name==='mwd_conversion_confirm_demo').length,1);
});
test('A-B-A obsolete conversion rejection cannot report an error or release new request',async()=>{
 const h=harness(),old=h.confirmSwap(Q);await tick();h.cycle();
 const fresh=h.loadSwapWallet();h.calls[0].resolve({error:{message:'old error'}});await old;
 assert.equal(h.alerts.length,0);assert.ok(h.token.current);assert.ok(h.saved());
 h.calls[1].resolve({data:{}});await fresh;
 assert.equal(h.token.current,null);
});
