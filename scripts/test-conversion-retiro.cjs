const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');

const app = fs.readFileSync(require.resolve('../App.js'), 'utf8');
function section(start, end) {
  const from = app.indexOf(start);
  const to = app.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from, start);
  return app.slice(from, to);
}

const q={quoteId:'12345678-1234-4234-8234-123456789abc',fromAsset:'COIN',toAsset:'STABLE',amountInMicro:1000000,amountOutMicro:90000,feeOutMicro:1000};
const conversionId='469bea32-c0b9-43bd-b2e4-cadcaf0a3883';
const confirmed=(status='ok')=>({data:{status,conversionId,realPaymentsEnabled:false}});
const reconciled=(status='executed',extra={})=>({data:{...q,mode:'sandbox_only',realPaymentsEnabled:false,status,conversionId:status==='expired'?null:conversionId,...extra}});

function device(rpc, storage = new Map()) {
  const notices = [];
  const ctx = vm.createContext({
    notices, userId: 'A', isCurrentUser: id => id === ctx.userId, isFinancialAction: id => id === ctx.userId,
    accountPrivacyRef:{current:{blocked:false}}, pickupOrdersBusyRef:{current:false}, pickupCancelBusyRef:{current:false},
    supabase: { rpc }, message: (title, detail) => notices.push([title, detail]),
    AsyncStorage: {
      getItem: async key => storage.get(key) ?? null, setItem: async (key, value) => storage.set(key, value),
      removeItem: async key => storage.delete(key),
    },
    swapQuoteRef: { current: {...q} }, swapBusyTokenRef: { current: null },
    swapBusy: false, pickupBusyRef: { current: false }, pickupPendingRef: { current: null },
    pendingPickup: null, pickupPendingError: '', pickupAmount: '10.00',
    uniqueRequestId: () => '469bea32-c0b9-43bd-b2e4-cadcaf0a3883',
  });
  for (const key of ['SwapBusy','SwapAmount','SwapWallet','SwapQuote','PickupBusy','PendingPickup',
    'PickupPendingError','PickupAmount','PickupResult','PickupOrders','PickupOrdersBusy','PickupCancelBusy']) {
    ctx['set' + key] = value => { ctx[key[0].toLowerCase() + key.slice(1)] = value; };
  }
  vm.runInContext([
    section('const LIMIT_CENTS', 'function uniqueRequestId'),
    section('function beginSwapBusy', 'useEffect(() =>'),
    section('async function loadSwapWallet', 'function navigate'),
  ].join('\n'), ctx);
  return ctx;
}

test('el doble toque confirma una sola cotización y el fallo de lectura posterior queda separado', async () => {
  let finish;
  const calls = [];
  const ctx = device(async (name, args) => {
    calls.push(name);
    if (name === 'mwd_conversion_wallet_demo') throw Error('offline');
    assert.equal(args.p_quote_id, q.quoteId);
    if (name === 'mwd_conversion_reconcile_demo') return reconciled();
    await new Promise(resolve => { finish = resolve; });
    return confirmed();
  });
  const first = ctx.confirmSwap(q.quoteId);
  await ctx.confirmSwap(q.quoteId);
  await new Promise(resolve => setImmediate(resolve));
  finish();
  await first;
  assert.deepEqual(calls, ['mwd_conversion_confirm_demo','mwd_conversion_reconcile_demo','mwd_conversion_wallet_demo']);
  assert.equal(ctx.swapQuoteRef.current, null);
  assert.equal(ctx.notices.at(-1)[0], 'Saldo pendiente de actualizar');
});

for (const [status, reason, keep] of [
  [400, 'Cotización vencida', false], [400, 'Reconciliación pendiente', true], [0,'Sin conexión',true],
]) {
  test('conversión ante ' + reason, async () => {
    const ctx = device(async name => name === 'mwd_conversion_reconcile_demo' && !keep ? reconciled('expired') : ({status, error:{code:'P0001',message:reason}}));
    await ctx.confirmSwap(q.quoteId);
    assert.equal(ctx.swapQuoteRef.current?.quoteId, keep ? q.quoteId : undefined);
    assert.equal(ctx.swapBusy, false);
    assert.equal(ctx.notices[0][0], keep ? 'Conversión no confirmada' : 'Cotización vencida');
  });
}

test('retiro a Honduras conserva la referencia al reiniciar y resiste dos toques', async () => {
  const storage = new Map();
  const attempts = [];
  let finish;
  const ctx = device(async (name,args) => {
    assert.equal(name,'mwd_pickup_create_demo');
    assert.equal(args.p_destination_country,'HN');
    assert.equal(args.p_amount_cents,1000);
    attempts.push(args.p_request_id);
    await new Promise(resolve => { finish = resolve; });
    throw Error('Respuesta perdida');
  }, storage);
  const first = ctx.createDemoPickup();
  await new Promise(resolve => setImmediate(resolve));
  await ctx.createDemoPickup();
  finish();
  await first;
  assert.equal(storage.size,1);
  const restarted = device(async (name,args) => {
    attempts.push(args.p_request_id);
    return {data:{status:'already_created',orderId:'469bea32-c0b9-43bd-b2e4-cadcaf0a3883',realPaymentsEnabled:false,pickupCode:null}};
  }, storage);
  restarted.uniqueRequestId = () => assert.fail('El reintento debe usar el identificador guardado');
  await restarted.recoverPendingPickup();
  assert.equal(restarted.pickupAmount,'10.00');
  await restarted.createDemoPickup();
  assert.deepEqual(attempts,[attempts[0],attempts[0]]);
  assert.equal(restarted.pickupResult.pickupCode,null);
  assert.equal(restarted.notices.at(-1)[0],'Orden ficticia recuperada');
  assert.equal(storage.size,0);
});

test('la confirmación de A que llega tras cambiar a B no modifica la pantalla de B', async () => {
  let finish;
  const ctx = device(() => new Promise(resolve => { finish = resolve; }));
  const pending = ctx.confirmSwap(q.quoteId);
  await new Promise(resolve => setImmediate(resolve));
  ctx.userId = 'B';
  const walletB={coinMicro:42};
  ctx.swapWallet=walletB;
  finish({data:{status:'ok'}});
  await pending;
  assert.deepEqual(ctx.notices,[]);
  assert.equal(ctx.swapWallet,walletB);
});


test('retiro con respuesta incompleta conserva la referencia', async () => {
  const storage = new Map();
  const ctx = device(async () => ({data:{status:'created'}}), storage);
  await ctx.createDemoPickup();
  assert.equal(storage.size,1);
  assert.equal(ctx.pickupResult,null);
  assert.equal(ctx.notices.at(-1)[0],'Retiro pendiente de confirmar');
});

for (const failure of ['getItem','setItem']) {
  test('retiro: fallo local '+failure+' impide enviar y exige revisión', async () => {
    let calls=0; const ctx=device(async()=>{calls++;throw Error('RPC no esperada');});
    ctx.AsyncStorage[failure]=async()=>{throw Error('Almacenamiento no disponible');};
    await ctx.createDemoPickup();
    assert.equal(calls,0); assert.match(ctx.pickupPendingError,/referencia local/);
    assert.equal(ctx.notices.at(-1)[0],'Referencia de retiro no verificada'); assert.equal(ctx.pickupBusy,false);
  });
}

for (const [label,method,reply,stateKey] of [
  ['conversion wallet','loadSwapWallet',{data:{coinMicro:999}},'swapWallet'],
  ['pickup list','loadPickupOrders',{data:[{orderId:'old'}]},'pickupOrders'],
  ['conversion quote','requestSwapQuote',{data:{quoteId:'old'}},'swapQuote'],
]) {
  test(label+' discards response across privacy block and successful retry', async () => {
    let finish;
    const ctx=device(()=>new Promise(resolve=>{finish=resolve;}));
    ctx.swapAmount='1';ctx.swapFrom='COIN';
    const pending=ctx[method]();
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(typeof finish,'function');
    ctx.accountPrivacyRef.current={blocked:true};
    ctx.accountPrivacyRef.current={blocked:false};
    const fresh={fresh:true};ctx[stateKey]=fresh;
    finish(reply);await pending;
    assert.equal(ctx[stateKey],fresh);assert.deepEqual(ctx.notices,[]);
    assert.equal(ctx.swapBusyTokenRef.current,null);
    assert.equal(ctx.pickupOrdersBusyRef.current,false);
  });
}
for (const [label,method,args,reply,key] of [
  ['conversion confirmation','confirmSwap',[q.quoteId],{data:{status:'ok'}},'mwd:pending-swap:A'],
  ['pickup creation','createDemoPickup',[],{data:{status:'created',orderId:'469bea32-c0b9-43bd-b2e4-cadcaf0a3883',realPaymentsEnabled:false,isFunded:false,canPayOut:false,amountCents:1000,destinationCountry:'HN',pickupCode:'SIM-SECRET'}},'mwd_pending_pickup:A'],
]) {
  test(label+' preserves durable reference and suppresses late result', async ()=>{
    const storage=new Map();let finish;let calls=0;
    const ctx=device(()=>{calls++;return new Promise(resolve=>{finish=resolve;});},storage);
    const pending=ctx[method](...args);
    await new Promise(resolve=>setImmediate(resolve));
    assert.ok(storage.has(key));
    ctx.accountPrivacyRef.current={blocked:true};
    await ctx[method](...args);
    ctx.accountPrivacyRef.current={blocked:false};
    finish(reply);await pending;
    assert.equal(calls,1);assert.ok(storage.has(key));assert.deepEqual(ctx.notices,[]);
    assert.equal(ctx.swapBusyTokenRef.current,null);assert.equal(ctx.pickupBusyRef.current,false);
    assert.ok(!ctx.pickupResult?.pickupCode);
  });
}

for (const [label, confirmation, result, cleared] of [
  ['lost confirmation, executed', null, reconciled(), true],
  ['HTTP rejection, unavailable reconciliation', {status:400,error:{code:'22023'}}, {error:{message:'offline'}}, false],
  ['different amount', confirmed(), reconciled('executed',{amountOutMicro:999}), false],
  ['contradictory confirmation', confirmed(), reconciled('expired'), false],
  ['real payments enabled', confirmed(), reconciled('executed',{realPaymentsEnabled:true}), false],
]) {
  test(label, async () => {
    const storage=new Map(), calls=[];
    const ctx=device(async name=>{
      calls.push(name);
      if(name==='mwd_conversion_confirm_demo'){
        if(!confirmation)throw Error('connection lost');
        return confirmation;
      }
      if(name==='mwd_conversion_reconcile_demo')return result;
      if(name==='mwd_conversion_wallet_demo')return {data:{coinMicro:1}};
      throw Error('Unexpected RPC');
    },storage);
    await ctx.confirmSwap(q.quoteId);
    assert.equal(storage.has('mwd:pending-swap:A'),!cleared);
    assert.equal(calls.filter(name=>name==='mwd_conversion_confirm_demo').length,1);
    assert.equal(calls.filter(name=>name==='mwd_conversion_reconcile_demo').length,1);
  });
}
