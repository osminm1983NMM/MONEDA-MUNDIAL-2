'use strict';
// Manual synthetic differential only; no SDK, network or device.
if (process.env.MWD_STARTUP_GATE_TEST_AUTHORIZED !== '1') {
  throw Error('Explicit synthetic recovery validation authorization required');
}
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');
const renderer = path.resolve(__dirname, '../proposals/render-demo-recovery-unexpected-event.cjs');
const raw = fs.readFileSync(renderer);
assert.equal(crypto.createHash('sha1').update('blob ' + raw.length + '\0').update(raw).digest('hex'),
  '9a7660c5a0e72151cd89442841260554616f2111');
const { createRecoveryQuarantine } = require('../proposals/demo-recovery-quarantine.cjs');
const generated = execFileSync(process.execPath, [renderer], { encoding: 'utf8', timeout: 10000, maxBuffer: 1024 * 1024 });
const start = '    const { data: { subscription } } = supabase.auth.onAuthStateChange(';
const end = '    const linkingSubscription = Linking.addEventListener';
assert.equal(generated.split(start).length, 2);
assert.equal(generated.split(end).length, 2);
assert.ok(generated.indexOf(end) > generated.indexOf(start));
const block = generated.slice(generated.indexOf(start), generated.indexOf(end));
const flush = () => new Promise(resolve => setImmediate(resolve));
const session = { user: { id: 'synthetic-A' } };

async function harness({ failWrite = false } = {}) {
  const values = new Map(), events = [];
  const storage = {
    getItem: async key => values.get(key) ?? null,
    setItem: async (key, value) => {
      if (failWrite) throw Error('synthetic storage failure');
      values.set(key, value);
    },
    removeItem: async key => { values.delete(key); },
  };
  const quarantine = createRecoveryQuarantine(storage, 'sb-fixture-auth-token');
  await quarantine.restore();
  let callback;
  const context = vm.createContext({
    active: true, authEventReceived: false, manualRecoveryExchange: false,
    authEventUserRef: { current: session.user.id },
    recoveryActorRef: { current: null },
    recoveryQuarantine: quarantine,
    invalidateFinancialSession: () => events.push('invalidate'),
    setQuarantineBlocked: v => events.push(v ? 'blocked' : 'unblocked'),
    setNewPassword: v => assert.equal(v, ''),
    setConfirmNewPassword: v => assert.equal(v, ''),
    setScreen: v => events.push(v),
    setSession: () => {},
    setAuthLoading: () => {},
    supabase: { auth: { onAuthStateChange: fn => {
      callback = fn;
      return { data: { subscription: {} } };
    } } },
  });
  vm.runInContext(block, context, { timeout: 1000 });
  return { context, quarantine, storage, events, emit: (event, next = session) => callback(event, next) };
}

test('independent event blocks immediately and persists marker', async () => {
  const h = await harness();
  h.emit('PASSWORD_RECOVERY');
  assert.equal(h.quarantine.isBlocked(), true);
  assert.equal(h.context.recoveryActorRef.current, null);
  assert.ok(h.events.includes('invalidate'));
  assert.ok(h.events.includes('blocked'));
  assert.ok(!h.events.includes('CambiarContraseña'));
  await flush();
  const restarted = createRecoveryQuarantine(h.storage, 'sb-fixture-auth-token');
  await restarted.restore();
  assert.equal(restarted.isBlocked(), true);
});

test('ordinary sign-in does not set recovery marker', async () => {
  const h = await harness();
  h.emit('SIGNED_IN');
  await flush();
  assert.equal(h.quarantine.isBlocked(), false);
  assert.ok(!h.events.includes('blocked'));
});

test('manual exchange event leaves existing generation intact', async () => {
  const h = await harness();
  const generation = await h.quarantine.begin();
  h.context.manualRecoveryExchange = true;
  h.emit('PASSWORD_RECOVERY');
  await flush();
  assert.equal(h.quarantine.currentRevision(), generation);
  assert.equal(h.quarantine.isBlocked(), true);
  assert.equal(h.context.recoveryActorRef.current, null);
  assert.ok(!h.events.includes('CambiarContraseña'));
});

test('late duplicate event invalidates prior generation and blocks', async () => {
  const h = await harness();
  const generation = await h.quarantine.begin();
  h.context.recoveryActorRef.current = session.user.id;
  h.emit('PASSWORD_RECOVERY');
  await flush();
  assert.ok(h.quarantine.currentRevision() > generation);
  assert.equal(h.context.recoveryActorRef.current, null);
  await assert.rejects(h.quarantine.resolve(generation, 'signed-out-no-session'));
});

test('unexpected event without actor is contained even during manual exchange', async () => {
  const h = await harness();
  const generation = await h.quarantine.begin();
  h.context.manualRecoveryExchange = true;
  h.emit('PASSWORD_RECOVERY', null);
  assert.ok(h.quarantine.currentRevision() > generation);
  assert.equal(h.quarantine.isBlocked(), true);
  await flush();
});

test('storage failure keeps current process blocked', async () => {
  const h = await harness({ failWrite: true });
  h.emit('PASSWORD_RECOVERY');
  await flush();
  assert.equal(h.quarantine.isBlocked(), true);
  assert.ok(!h.events.includes('unblocked'));
  // No claim of persistence after a storage failure or immediate process death.
});

test('unmounted callback makes no state changes', async () => {
  const h = await harness();
  h.context.active = false;
  h.emit('PASSWORD_RECOVERY');
  await flush();
  assert.deepEqual(h.events, []);
  assert.equal(h.quarantine.isBlocked(), false);
});
// Scope: exact generated callback and actual marker helper with fake storage.
// Does not prove SDK reachability/order, exchange execution, device persistence,
// rendering, server authorization, or recovery after abrupt loss before writing.

test('live financial gate denies access before startup and during recovery', () => {
  const start = '  const isFinancialSessionCurrent = ';
  assert.equal(generated.split(start).length, 2);
  const expression = generated.slice(generated.indexOf(start) + start.length).split(';')[0];
  const ready = { current: false }, actor = { current: null }, resolving = { current: false };
  let blocked = false;
  const gate = vm.runInNewContext(expression, {
    financialStartupReadyRef: ready,
    recoveryResolutionRef: resolving,
    recoveryQuarantine: { isBlocked: () => blocked },
    recoveryActorRef: actor,
    isCurrentUser: id => id === 'synthetic-A',
  });
  assert.equal(gate('synthetic-A'), false);
  ready.current = true;
  assert.equal(gate('synthetic-A'), true);
  assert.equal(gate('synthetic-B'), false);
  resolving.current = true;
  assert.equal(gate('synthetic-A'), false);
  resolving.current = false;
  blocked = true;
  assert.equal(gate('synthetic-A'), false);
  blocked = false;
  actor.current = 'synthetic-A';
  assert.equal(gate('synthetic-A'), false);
  actor.current = null;
  ready.current = false;
  assert.equal(gate('synthetic-A'), false);
});

function operationHarness({ existing = false, pause = 'storage' } = {}) {
  const begin = '  async function executeOperation(';
  const end = '  function prepareOperation(';
  assert.equal(generated.split(begin).length, 2);
  assert.equal(generated.split(end).length, 2);
  const section = generated.slice(generated.indexOf(begin), generated.indexOf(end));
  let release, entered;
  const suspended = new Promise(resolve => { release = resolve; });
  const atBoundary = new Promise(resolve => { entered = resolve; });
  let allowed = true;
  const calls = [], ui = [];
  let saved = existing ? JSON.stringify({
    userId: 'synthetic-A', type: 'transfer', cents: 100,
    code: 'synthetic-B', id: 'synthetic-request',
  }) : null;
  const context = vm.createContext({
    userId: 'synthetic-A',
    busyRef: { current: false }, pendingRef: { current: null },
    recoveryActorRef: { current: null },
    verifiedWalletRef: { current: {} },
    refreshAccountVersionRef: { current: 0 },
    isFinancialSessionCurrent: id => allowed && id === 'synthetic-A',
    pendingOperationStorageKey: () => 'synthetic-key',
    parsePendingOperation: value => JSON.parse(value),
    canStartVerifiedWalletOperation: () => true,
    uniqueRequestId: () => 'synthetic-request',
    AsyncStorage: {
      getItem: async () => saved,
      setItem: async (_, value) => {
        if (pause === 'storage') { entered(); await suspended; }
        saved = value;
      },
      removeItem: async () => { saved = null; calls.push('remove'); },
    },
    supabase: { rpc: async (name) => {
      calls.push(name);
      if (pause === 'status' || pause === 'response') { entered(); await suspended; }
      return { data: name === 'mwd_operation_status_demo' ? { status: 'unconfirmed' } :
        { status: 'ok', operation_id: '00000000-0000-4000-8000-000000000001' } };
    } },
    setBusy: () => {}, setPendingOperation: () => {}, setSyncing: () => {},
    setWallet: () => {}, setAmount: () => {}, setRecipientCode: () => {},
    setScreen: value => ui.push(value),
    setPendingOperationRecoveryError: () => {},
    message: title => ui.push(title),
    refreshAccount: async () => { calls.push('refresh'); },
  });
  const execute = vm.runInContext('(' + section.trim() + ')', context, { timeout: 1000 });
  return { execute, atBoundary, release, calls, ui,
    block: () => { allowed = false; }, reference: () => saved };
}

test('transfer interrupted during reference storage cannot dispatch a financial write', { timeout: 2000 }, async () => {
  const h = operationHarness();
  const operation = h.execute('transfer', 100, 'synthetic-B');
  await h.atBoundary;
  h.block();
  h.release();
  await operation;
  assert.deepEqual(h.calls, []);
  assert.ok(h.reference());
  assert.deepEqual(h.ui, []);
});

test('recovery while checking an old reference prevents resubmission', { timeout: 2000 }, async () => {
  const h = operationHarness({ existing: true, pause: 'status' });
  const operation = h.execute('transfer', 100, 'synthetic-B');
  await h.atBoundary;
  h.block();
  h.release();
  await operation;
  assert.deepEqual(h.calls, ['mwd_operation_status_demo']);
  assert.ok(h.reference());
  assert.deepEqual(h.ui, []);
});

test('late write response during recovery leaves reference for reconciliation', { timeout: 2000 }, async () => {
  const h = operationHarness({ pause: 'response' });
  const operation = h.execute('transfer', 100, 'synthetic-B');
  await h.atBoundary;
  h.block();
  h.release();
  await operation;
  assert.deepEqual(h.calls, ['mwd_transfer_demo']);
  assert.ok(h.reference());
  assert.deepEqual(h.ui, []);
});
// These three cases exercise the generated transfer continuation, not the
// backend, real storage or React. A dispatched RPC may have committed.
