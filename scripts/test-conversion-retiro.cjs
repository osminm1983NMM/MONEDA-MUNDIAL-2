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

const A='00000000-0000-4000-8000-000000000001',B='00000000-0000-4000-8000-000000000002';
const Q='12345678-1234-4234-8234-123456789abc',C='469bea32-c0b9-43bd-b2e4-cadcaf0a3883';
const q={quoteId:Q,status:'quoted',provider:'synthetic_sandbox',fromAsset:'COIN',toAsset:'STABLE',amountInMicro:1000000,grossOutMicro:2000000,feeOutMicro:100000,amountOutMicro:1900000,stablePerCoin:2,expiresAt:'2026-01-01T00:00:00Z',realPaymentsEnabled:false,priceIsReal:false};
const response=(status,quote=q)=>({mode:'sandbox_only',realPaymentsEnabled:false,status,quoteId:quote.quoteId,fromAsset:quote.fromAsset,toAsset:quote.toAsset,amountInMicro:quote.amountInMicro,amountOutMicro:quote.amountOutMicro,feeOutMicro:quote.feeOutMicro,conversionId:['executed','ok'].includes(status)?C:null});

function device(rpc, storage = new Map()) {
  const notices = [];
  const ctx = vm.createContext({
    notices, userId: A, isCurrentUser: id => id === ctx.userId,
    accountPrivacyRef:{current:{blocked:false}}, pickupOrdersBusyRef:{current:false}, pickupCancelBusyRef:{current:false},
    supabase: { rpc }, message: (title, detail) => notices.push([title, detail]),
    AsyncStorage: {
      getItem: async key => storage.get(key)??null, setItem: async (key, value) => storage.set(key, value),
      removeItem: async key => storage.delete(key),
      compareAndSet:async(k,e,v,active)=>{if(!active()||(storage.get(k)??null)!==e)return false;storage.set(k,v);return true;},
      compareAndRemove:async(k,e,active)=>{if(!active()||(storage.get(k)??null)!==e)return false;storage.delete(k);return true;},
    },
    swapQuoteRef: { current: q }, swapWallet:{}, swapFrom:'COIN', swapAmount:'1', swapBusyTokenRef: { current: null },
    swapBusy: false, pickupBusyRef: { current: false }, pickupPendingRef: { current: null },
    pendingPickup: null, pickupPendingError: '', pickupAmount: '10.00',
    uniqueRequestId: () => '469bea32-c0b9-43bd-b2e4-cadcaf0a3883',
  });
  for (const key of ['SwapBusy','SwapAmount','SwapWallet','SwapQuote','SwapFrom','PickupBusy','PendingPickup',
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
    assert.equal(args.p_quote_id, Q);
    if(name==='mwd_conversion_reconcile_demo')return {data:response('quoted')};
    await new Promise(resolve => { finish = resolve; });
    return { data: response('ok') };
  });
  const first = ctx.confirmSwap(Q);
  await ctx.confirmSwap(Q);
  await new Promise(resolve => setImmediate(resolve));
  finish();
  await first;
  assert.deepEqual(calls, ['mwd_conversion_reconcile_demo','mwd_conversion_confirm_demo','mwd_conversion_wallet_demo']);
  assert.equal(ctx.swapQuoteRef.current, null);
  assert.equal(ctx.notices.at(-1)[0], 'Saldo pendiente de actualizar');
});

for (const [status, reason, keep] of [
  [400, 'Cotización vencida', true], [400, 'Reconciliación pendiente', true], [0,'Sin conexión',true],
]) {
  test('conversión ante ' + reason, async () => {
    const storage=new Map();
    const ctx = device(async () => ({status, error:{code:'P0001',message:reason}}),storage);
    await ctx.confirmSwap(Q);
    assert.equal(ctx.swapQuoteRef.current,null);
    assert.equal(storage.has('mwd:pending-swap:'+A),keep);
    assert.equal(ctx.swapBusy, false);
    assert.equal(ctx.notices[0][0], 'Conversión no confirmada');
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
  const pending = ctx.confirmSwap(Q);
  await new Promise(resolve => setImmediate(resolve));
  ctx.userId = B;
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
  ['conversion confirmation','confirmSwap',[Q],{data:{status:'ok'}},'mwd:pending-swap:'+A],
  ['pickup creation','createDemoPickup',[],{data:{status:'created',orderId:'469bea32-c0b9-43bd-b2e4-cadcaf0a3883',realPaymentsEnabled:false,isFunded:false,canPayOut:false,amountCents:1000,destinationCountry:'HN',pickupCode:'SIM-SECRET'}},'mwd_pending_pickup:'+A],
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
