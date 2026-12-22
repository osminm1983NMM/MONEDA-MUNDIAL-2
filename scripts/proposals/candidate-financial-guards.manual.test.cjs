'use strict';
// Manual only: node --test scripts/proposals/candidate-financial-guards.manual.test.cjs
// No network, hosted credentials, device, database or writes outside process memory.
const test = require('node:test');
const assert = require('node:assert/strict');
const g = require('../../candidate-financial-guards.js');
const actor = 'fixture-a', other = 'fixture-b';
const id = '11111111-1111-4111-8111-111111111111';
const now = '2026-12-20T12:00:00Z';
const expires = '2026-12-21T12:00:00Z';
const op = {id,source_user_id:actor,destination_user_id:other,amount_cents:100,kind:'transfer',created_at:now};
const pending = {userId:actor,id,type:'transfer',cents:100,code:'MWD-0123456789ABCDEF'};
const quote = {quoteId:id,toAsset:'STABLE',amountOutMicro:1000000,feeOutMicro:1000,expiresAt:expires};
const pickup = {userId:actor,id,cents:100,destinationCountry:'HN'};
const order = {orderId:id,destinationCountry:'HN',amountCents:100,currency:'MWD',status:'pending',createdAt:now,expiresAt:expires};
const json = JSON.stringify;

test('01 exact cents and decimal comma', () => {
  assert.equal(g.amountToCents('0.29'),29);
  assert.equal(g.amountToCents('10,01'),1001);
});
test('02 amount boundaries', () => {
  assert.equal(g.amountToCents('0.01'),1);
  assert.equal(g.amountToCents('1000000.00'),g.LIMIT_CENTS);
});
test('03 reject invalid amounts', () => {
  for (const x of ['0','-1','1.001','1e3','1000000.01','Infinity','',null,1])
    assert.equal(g.amountToCents(x),null);
});
test('04 unknown value never presented as zero', () => {
  assert.equal(g.formatMWD(null),'No verificado');
  assert.equal(g.formatMWD(0),'0.00');
  assert.equal(g.formatMWD(29),'0.29');
});
test('05 available excludes reserves', () => {
  assert.equal(g.availableWalletCents({balance_cents:1000000,reserved_cents:200000}),800000);
});
test('06 full reservation means zero available', () => {
  assert.equal(g.availableWalletCents({balance_cents:100,reserved_cents:100}),0);
});
test('07 invalid reserve data fail closed', () => {
  for (const w of [null,{balance_cents:100},{balance_cents:100,reserved_cents:101},
    {balance_cents:100,reserved_cents:-1},{balance_cents:1.5,reserved_cents:0},
    {balance_cents:100,reserved_cents:'0'}]) assert.equal(g.availableWalletCents(w),null);
});
test('08 history accepts own incoming and outgoing records', () => {
  assert.equal(g.validAccountHistory([op],actor),true);
  assert.equal(g.validAccountHistory([op],other),true);
});
test('09 history rejects unrelated accounts', () => {
  assert.equal(g.validAccountHistory([op],'fixture-c'),false);
});
test('10 history rejects duplicate references', () => {
  assert.equal(g.validAccountHistory([op,{...op}],actor),false);
});
test('11 history rejects invalid cents or dates', () => {
  for (const o of [{...op,amount_cents:0},{...op,amount_cents:1.2},{...op,created_at:'invalid'}])
    assert.equal(g.validAccountHistory([o],actor),false);
});
test('12 local transfer recovery preserves ID', () => {
  assert.deepEqual(g.readPending(json(pending),actor),pending);
});
test('13 local transfer recovery rejects second account', () => {
  assert.throws(()=>g.readPending(json(pending),other));
});
test('14 local transfer rejects corrupted or mismatched inputs', () => {
  for(const p of [{...pending,id:'bad'},{...pending,cents:0},{...pending,code:'bad'},{...pending,type:'contribution'}])
    assert.throws(()=>g.readPending(json(p),actor));
  assert.throws(()=>g.readPending('{',actor));
});
test('15 contribution uses no recipient code', () => {
  const p={...pending,type:'contribution',code:''};
  assert.deepEqual(g.readPending(json(p),actor),p);
});
test('16 swap wallet values must be nonnegative integer units', () => {
  assert.equal(g.validSwapWallet({coinMicro:1,stableMicro:0}),true);
  assert.equal(g.validSwapWallet({coinMicro:-1,stableMicro:0}),false);
  assert.equal(g.validSwapWallet({coinMicro:1,stableMicro:0.5}),false);
});
test('17 valid conversion quote structure', () => {
  assert.equal(g.validSwapQuote(quote),true);
});
test('18 reject malformed fees, amount, asset, timestamp or ID', () => {
  for (const q of [{...quote,feeOutMicro:-1},{...quote,amountOutMicro:0},
    {...quote,toAsset:'USD'},{...quote,expiresAt:'invalid'},{...quote,quoteId:'bad'}])
    assert.equal(g.validSwapQuote(q),false);
});
test('19 recover same conversion reference even if historical', () => {
  assert.deepEqual(g.readPendingSwap(json({userId:actor,quote:boundQuote}),actor),boundQuote);
});
test('20 conversion recovery rejects cross-account or corrupt record', () => {
  assert.throws(()=>g.readPendingSwap(json({userId:actor,quote:boundQuote}),other));
  assert.throws(()=>g.readPendingSwap(json({userId:actor,quote:null}),actor));
});
test('21 Honduras recovery retains exact original ID and cents', () => {
  assert.deepEqual(g.readPendingPickup(json(pickup),actor),pickup);
});
test('22 reject foreign account, route or out-of-range withdrawal', () => {
  assert.throws(()=>g.readPendingPickup(json(pickup),other));
  for (const p of [{...pickup,destinationCountry:'SV'},{...pickup,cents:99},{...pickup,cents:100001}])
    assert.throws(()=>g.readPendingPickup(json(p),actor));
});
test('23 order list discards unrecognized fields including pickup codes', () => {
  const parsed = g.validatePickupOrders([{...order,pickupCode:'synthetic'}]);
  assert.deepEqual(parsed,[order]);
  assert.equal(Object.isFrozen(parsed[0]),true);
});
test('24 reject duplicate or invalid order state', () => {
  assert.equal(g.validatePickupOrders([order,order]),null);
  assert.equal(g.validatePickupOrders([{...order,status:'unknown'}]),null);
  assert.equal(g.validatePickupOrders([{...order,destinationCountry:'SV'}]),null);
});
test('25 distinguish empty list from invalid list', () => {
  assert.deepEqual(g.validatePickupOrders([]),[]);
  assert.equal(g.validatePickupOrders(null),null);
});
test('26 bounded read releases capacity after success', async () => {
  const read=g.createBoundedReader(1);
  assert.equal(await read(async()=>42),42);
  assert.equal(await read(async()=>43),43);
});
test('27 bounded read releases capacity after rejection', async () => {
  const read=g.createBoundedReader(1);
  await assert.rejects(read(async()=>{throw Error('fixture failure');}),/fixture failure/);
  assert.equal(await read(async()=>42),42);
});
test('28 timed-out transport keeps capacity until actual settlement', async () => {
  const read=g.createBoundedReader(1);
  let release, signal;
  const pendingRead=read(s=>{signal=s;return new Promise(resolve=>{release=resolve;});},20);
  await assert.rejects(pendingRead,/READ_TIMEOUT/);
  assert.equal(signal.aborted,true);
  await assert.rejects(read(async()=>42),/READ_BUSY/);
  release('late');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(await read(async()=>42),42);
});


test('29 confirmed reference must match type, amount and recipient', () => {
  const result={mode:'sandbox_only',realPaymentsEnabled:false,requestId:pending.id,operationId:id,status:'processed',kind:'transfer',amountCents:100,recipientCode:pending.code};
  assert.equal(g.classifyOperationRecovery(pending,result,null),'processed');
  assert.equal(g.classifyOperationRecovery(pending,{...result,amountCents:'100'},null),'processed');
  for (const patch of [{amountCents:101},{amountCents:'1e2'},{amountCents:[100]},{kind:'contribution'},{recipientCode:'different'}])
    assert.equal(g.classifyOperationRecovery(pending,{...result,...patch},null),'invalid');
});
test('30 unknown or absent remote state cannot authorize a write', () => {
  for(const result of [null,{}, {status:'unknown'}, {status:'failed'}])
    assert.equal(g.classifyOperationRecovery(pending,result,null),'invalid');
});
test('31 unconfirmed recovery requires exact reference and intent', () => {
  const result={mode:'sandbox_only',realPaymentsEnabled:false,requestId:pending.id,status:'unconfirmed'};
  const intent={requestId:pending.id,type:pending.type,cents:pending.cents,code:pending.code};
  assert.equal(g.classifyOperationRecovery(pending,result,intent),'retry');
  for(const patch of [{requestId:undefined},{requestId:'other'},{cents:101},{code:'other'},{type:'contribution'}])
    assert.equal(g.classifyOperationRecovery(pending,result,{...intent,...patch}),'review');
  assert.equal(g.classifyOperationRecovery(pending,result,null),'review');
});
test('32 confirmation may be consumed only once', () => {
  const guard=g.createConfirmationGuard(), confirm=guard.issue();
  assert.equal(confirm(),true);
  assert.equal(confirm(),false);
});
test('33 form edit or navigation invalidates outstanding confirmation', () => {
  const guard=g.createConfirmationGuard(), old=guard.issue();
  guard.invalidate();
  assert.equal(old(),false);
  assert.equal(guard.issue()(),true);
});
test('34 latest confirmation supersedes an older dialog', () => {
  const guard=g.createConfirmationGuard(), old=guard.issue(), next=guard.issue();
  assert.equal(old(),false);
  assert.equal(next(),true);
});

test('35 transfer status is correlated and synthetic only', () => {
  const result={mode:'sandbox_only',realPaymentsEnabled:false,requestId:pending.id,status:'unconfirmed'};
  for (const patch of [{requestId:'other'},{mode:'production'},{realPaymentsEnabled:true}])
    assert.equal(g.classifyOperationRecovery(pending,{...result,...patch},null),'invalid');
});
const boundQuote={...quote,fromAsset:'COIN',amountInMicro:2000000};
const reconciliation={mode:'sandbox_only',realPaymentsEnabled:false,quoteId:quote.quoteId,
  fromAsset:'COIN',toAsset:'STABLE',amountInMicro:2000000,amountOutMicro:quote.amountOutMicro,
  feeOutMicro:quote.feeOutMicro,status:'quoted',conversionId:null};
test('36 pending and expired conversion states are distinct', () => {
  assert.equal(g.classifyConversionRecovery(boundQuote,reconciliation),'quoted');
  assert.equal(g.classifyConversionRecovery(boundQuote,{...reconciliation,status:'expired'}),'expired');
});
test('37 executed conversion requires confirmed conversion ID', () => {
  assert.equal(g.classifyConversionRecovery(boundQuote,{...reconciliation,status:'executed',conversionId:id}),'executed');
  assert.equal(g.classifyConversionRecovery(boundQuote,{...reconciliation,status:'executed'}),'invalid');
});
test('38 mismatch in quote reference, direction, amounts, fee or mode fails closed', () => {
  for (const patch of [{quoteId:'other'},{fromAsset:'STABLE'},{amountInMicro:1},{amountOutMicro:2},
    {feeOutMicro:2},{realPaymentsEnabled:true},{status:'unknown'}])
    assert.equal(g.classifyConversionRecovery(boundQuote,{...reconciliation,...patch}),'invalid');
  assert.equal(g.classifyConversionRecovery(quote,reconciliation),'invalid');
});

// Added after the 20 December execution; these cases require fresh authorization.
test('pickup list rejects missing currency', () => {
  const {currency,...missing}=order;
  assert.equal(g.validatePickupOrders([missing]),null);
});
test('pickup list rejects incompatible or unverified currency', () => {
  for(const currency of ['USD','HNL','mwd',null,'']) assert.equal(g.validatePickupOrders([{...order,currency}]),null);
});

test('journal supports legacy and timestamped records without generating a new ID',()=>{
  for(const value of [pending,{...pending,createdAt:now}])
    assert.deepEqual(g.readPending(json(value),actor),value);
});
test('journal rejects unknown fields and malformed timestamps',()=>{
  for(const value of [{...pending,extra:true},{...pending,createdAt:'invalid'},{...pending,createdAt:null}])
    assert.throws(()=>g.readPending(json(value),actor));
});
test('journal rejects oversized input and missing account identity',()=>{
  assert.throws(()=>g.readPending(json(pending)+' '.repeat(4097),actor));
  assert.throws(()=>g.readPending(json({...pending,userId:''}),''));
});
test('zero UUID cannot authorize a journal replay or prove a processed transfer',()=>{
  const zero='00000000-0000-0000-0000-000000000000';
  assert.throws(()=>g.readPending(json({...pending,id:zero}),actor));
  const result={mode:'sandbox_only',realPaymentsEnabled:false,requestId:pending.id,
    status:'processed',amountCents:pending.cents,kind:pending.type,
    recipientCode:pending.code,operationId:zero};
  assert.equal(g.classifyOperationRecovery(pending,result,null),'invalid');
});
test('recovery classifier independently rejects invalid pending journals',()=>{
  const result={mode:'sandbox_only',realPaymentsEnabled:false,requestId:pending.id,status:'unconfirmed'};
  for(const value of [{...pending,cents:0},{...pending,userId:''},{...pending,extra:true}]){
    const intent={requestId:value.id,type:value.type,cents:value.cents,code:value.code};
    assert.equal(g.classifyOperationRecovery(value,result,intent),'invalid');
  }
});

test('pickup journal accepts legacy and timestamped records with original ID', () => {
  for (const value of [pickup,{...pickup,createdAt:now}])
    assert.deepEqual(g.readPendingPickup(json(value),actor),value);
});
test('pickup journal rejects unknown fields and invalid optional timestamps', () => {
  for (const value of [{...pickup,extra:true},{...pickup,createdAt:'invalid'},
    {...pickup,createdAt:null},{...pickup,createdAt:123}])
    assert.throws(()=>g.readPendingPickup(json(value),actor));
});
test('pickup journal rejects oversized input, missing identity and zero reference', () => {
  assert.throws(()=>g.readPendingPickup(json(pickup)+' '.repeat(4097),actor));
  assert.throws(()=>g.readPendingPickup(json({...pickup,userId:''}),''));
  assert.throws(()=>g.readPendingPickup(json({...pickup,id:'00000000-0000-0000-0000-000000000000'}),actor));
  assert.throws(()=>g.readPendingPickup({},actor));
});
 
test('conversion journal rejects incomplete quotes and unexpected fields', () => {
  for (const value of [{userId:actor,quote},{userId:actor,quote:boundQuote,extra:true},
    {userId:actor,quote:{...boundQuote,extra:true}}])
    assert.throws(()=>g.readPendingSwap(json(value),actor));
});
test('conversion journal rejects invalid direction and input amount', () => {
  for (const patch of [{fromAsset:'STABLE'},{fromAsset:'USD'},{amountInMicro:999999},
    {amountInMicro:10000000001},{amountInMicro:'2000000'},{amountInMicro:1.5}])
    assert.throws(()=>g.readPendingSwap(json({userId:actor,quote:{...boundQuote,...patch}}),actor));
});
test('conversion journal rejects oversized input and empty actor', () => {
  assert.throws(()=>g.readPendingSwap(json({userId:actor,quote:boundQuote})+' '.repeat(4097),actor));
  assert.throws(()=>g.readPendingSwap(json({userId:'',quote:boundQuote}),''));
  assert.throws(()=>g.readPendingSwap({},actor));
});
test('zero quote ID is not a valid conversion reference', () => {
  const zeroQuote={...boundQuote,quoteId:'00000000-0000-0000-0000-000000000000'};
  assert.equal(g.validSwapQuote(zeroQuote),false);
  assert.throws(()=>g.readPendingSwap(json({userId:actor,quote:zeroQuote}),actor));
  assert.equal(g.classifyConversionRecovery(zeroQuote,{...reconciliation,quoteId:zeroQuote.quoteId}),'invalid');
});

test('history cannot be attributed to an absent or blank account identity', () => {
  for (const missing of [undefined,null,'','   ',0]) {
    assert.equal(g.validAccountHistory([],missing),false);
    assert.equal(g.validAccountHistory([{...op,source_user_id:missing}],missing),false);
    assert.equal(g.validAccountHistory([{...op,destination_user_id:missing}],missing),false);
  }
  assert.equal(g.validAccountHistory([],actor),true);
});
