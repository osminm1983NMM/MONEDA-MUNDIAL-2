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
  '7650c47cdf8594cb9122f3c7b982d34feb8cb728');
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
  const ready = { current: false }, actor = { current: null };
  let blocked = false;
  const gate = vm.runInNewContext(expression, {
    financialStartupReadyRef: ready,
    recoveryQuarantine: { isBlocked: () => blocked },
    recoveryActorRef: actor,
    isCurrentUser: id => id === 'synthetic-A',
  });
  assert.equal(gate('synthetic-A'), false);
  ready.current = true;
  assert.equal(gate('synthetic-A'), true);
  assert.equal(gate('synthetic-B'), false);
  blocked = true;
  assert.equal(gate('synthetic-A'), false);
  blocked = false;
  actor.current = 'synthetic-A';
  assert.equal(gate('synthetic-A'), false);
  actor.current = null;
  ready.current = false;
  assert.equal(gate('synthetic-A'), false);
});
