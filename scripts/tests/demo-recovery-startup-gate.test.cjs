'use strict';
// Opt-in differential checks for the proposed startup gate, not the installed APK.
// No network, Supabase client, credentials, real accounts or financial operations.
// Run only with explicit authorization:
// MWD_STARTUP_GATE_TEST_AUTHORIZED=1 node --test scripts/tests/demo-recovery-startup-gate.test.cjs
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const { createHash } = require('node:crypto');
const path = require('node:path');
const vm = require('node:vm');

if (process.env.MWD_STARTUP_GATE_TEST_AUTHORIZED !== '1') {
  throw Error('Explicit synthetic startup validation authorization required');
}
const renderer = path.resolve(__dirname, '../proposals/render-demo-recovery-startup-gate.cjs');
const raw = readFileSync(renderer);
const digest = createHash('sha1').update('blob ' + raw.length + '\0').update(raw).digest('hex');
assert.equal(digest, 'bb96110f2a500195dfa85f1aa40d5896b85b28c7', 'Unreviewed proposal');
const generated = execFileSync(process.execPath, [renderer], {
  encoding: 'utf8', timeout: 10000, maxBuffer: 1024 * 1024,
});
const start = '    // Only bound the initial URL lookup and marker restoration, not an';
const end = '    return () => {\n      active = false;';
assert.equal(generated.split(start).length, 2, 'Missing or ambiguous start');
assert.equal(generated.split(end).length, 2, 'Missing or ambiguous end');
const from = generated.indexOf(start);
const to = generated.indexOf(end, from);
assert.ok(to > from, 'Unexpected startup block boundaries');
const block = generated.slice(from, to);
assert.ok(generated.includes('clearTimeout(startupTimer);\n      subscription.unsubscribe();'));
assert.ok(generated.includes('if (!quarantineReady || recoveryQuarantine.isBlocked()'));
assert.ok(generated.includes('{startupLinkFailed ? ('));

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
const flush = () => new Promise(resolve => setImmediate(resolve));

function harness() {
  const link = deferred();
  const marker = deferred();
  const exchange = deferred();
  const events = [];
  const timer = { fn: null, cleared: false };
  const context = vm.createContext({
    active: true, startupLinkFailed: false, startupTimer: null,
    startupQuarantine: marker.promise,
    Linking: { getInitialURL: () => link.promise },
    recoveryQuarantine: { isBlocked: () => true },
    handleAuthUrl: url => {
      events.push(['handle', url === null ? 'none' : 'synthetic']);
      return exchange.promise;
    },
    setQuarantineBlocked: value => events.push(['blocked', value]),
    setQuarantineReady: value => events.push(['ready', value]),
    invalidateFinancialSession: () => events.push(['invalidate']),
    setStartupLinkFailed: value => events.push(['failed', value]),
    setTimeout: (fn, ms) => {
      assert.equal(ms, 15000);
      timer.fn = fn;
      return 1;
    },
    clearTimeout: () => { timer.cleared = true; },
  });
  vm.runInContext(block, context, { timeout: 1000 });
  return { link, marker, exchange, events, context, timer,
    expire: () => { if (!timer.cleared) timer.fn(); },
    unmount: () => { context.active = false; timer.cleared = true; },
  };
}

test('restored session cannot pass startup gate before both lookups and handler finish', async () => {
  const h = harness();
  h.marker.resolve();
  await flush();
  assert.deepEqual(h.events, []);
  h.link.resolve('synthetic-recovery-link');
  await flush();
  assert.deepEqual(h.events, [['handle', 'synthetic']]);
  assert.equal(h.timer.cleared, true);
  h.expire();
  h.exchange.resolve();
  await flush();
  assert.deepEqual(h.events, [['handle', 'synthetic'], ['blocked', true], ['ready', true]]);
});

test('null URL still waits for marker restoration', async () => {
  const h = harness();
  h.link.resolve(null);
  await flush();
  assert.deepEqual(h.events, []);
  h.marker.resolve();
  h.exchange.resolve();
  await flush();
  assert.deepEqual(h.events, [['handle', 'none'], ['blocked', true], ['ready', true]]);
});

for (const stalled of ['link', 'marker']) {
  test('timeout stays closed after late ' + stalled + ' completion', async () => {
    const h = harness();
    if (stalled === 'link') h.marker.resolve(); else h.link.resolve(null);
    h.expire();
    await flush();
    assert.deepEqual(h.events, [['invalidate'], ['failed', true]]);
    if (stalled === 'link') h.link.resolve('synthetic-recovery-link'); else h.marker.resolve();
    h.exchange.resolve();
    await flush();
    assert.deepEqual(h.events, [['invalidate'], ['failed', true]]);
  });
}

test('native initial URL error does not publish details or enable access', async () => {
  const h = harness();
  h.marker.resolve();
  h.link.reject(Error('synthetic confidential error'));
  await flush();
  assert.deepEqual(h.events, [['invalidate'], ['failed', true]]);
});

test('unmount during lookup suppresses late state updates', async () => {
  const h = harness();
  h.unmount();
  h.link.resolve(null);
  h.marker.resolve();
  await flush();
  assert.deepEqual(h.events, []);
});

test('unmount during pending exchange suppresses late readiness', async () => {
  const h = harness();
  h.marker.resolve();
  h.link.resolve('synthetic-recovery-link');
  await flush();
  assert.deepEqual(h.events, [['handle', 'synthetic']]);
  h.unmount();
  h.exchange.resolve();
  await flush();
  assert.deepEqual(h.events, [['handle', 'synthetic']]);
});

// Scope: exact generated startup block with stubbed dependencies. Does not
// establish actual React rendering, SDK event order, handler deduplication,
// password change, marker persistence, device cleanup, or RPC authorization.
// Physical acceptance and the independent PASSWORD_RECOVERY event remain open.
