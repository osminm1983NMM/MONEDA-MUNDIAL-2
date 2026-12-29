'use strict';
// Draft regression for the enumerable data boundary only. No money, network,
// database or Android operations. Do not run without separate owner approval.
// This patch branch is not a frozen build candidate; existing source pins remain unchanged.
if (require.main !== module || process.argv.length !== 3 ||
    process.argv[2] !== 'MWD_REMITTANCE_ENUMERABLE_BOUNDARY_AUTHORIZED') {
  throw new Error('Separate explicit regression authorization required');
}
const assert = require('node:assert/strict');
const {snapshotFixture} = require('./mwd-remittance-fixture-snapshot.manual.cjs');
const {simulateOrderHistory} = require('./mwd-remittance-order-lifecycle.manual.cjs');
const {buildTrackingQuote} = require('./mwd-tracking-decimal-quote.manual.cjs');
const T = 1000000;
const mode = 'SYNTHETIC';
const orderId = 'demo-order000000000000';
const beneficiaryRef = 'demo-beneficiary00000000';
const makeOrder = () => ({
  mode, orderId, beneficiaryRef, quote: buildTrackingQuote('100.00', T),
  createdAtMs: T, events: [{mode, eventId: 'demo-event000000000000',
    orderId, to:'CONFIRMED', atMs:T+1}]
});
const hide = (record, name) => {
  const descriptor = Object.getOwnPropertyDescriptor(record, name);
  assert.ok(descriptor && Object.hasOwn(descriptor, 'value'));
  Object.defineProperty(record, name, {...descriptor, enumerable:false});
  return record;
};
const cases = [
  ['Ordinary frozen enumerable records remain accepted', () => {
    const input = Object.freeze({items:Object.freeze([Object.freeze({amount:'100'})])});
    assert.deepEqual(snapshotFixture(input), {items:[{amount:'100'}]});
  }],
  ['Root hidden field rejected', () => {
    assert.throws(() => snapshotFixture(hide({mode}, 'mode')), /enumerable fixture data fields/);
  }],
  ['Nested hidden amount rejected', () => {
    assert.throws(() => snapshotFixture({row:hide({amountMinor:'100'}, 'amountMinor')}), /enumerable fixture data fields/);
  }],
  ['Hidden array element rejected', () => {
    assert.throws(() => snapshotFixture(hide([{amount:'100'}], '0')), /enumerable fixture data array/);
  }],
  ['Normal synthetic lifecycle remains unchanged', () => {
    const result = simulateOrderHistory(makeOrder());
    assert.equal(result.state, 'CONFIRMED');
    assert.equal(result.principalMinor,'10000');
    assert.equal(result.settlementAuthorized,false);
  }],
  ['Hidden order field rejected', () => {
    assert.throws(() => simulateOrderHistory(hide(makeOrder(), 'orderId')), /enumerable data fields/);
  }],
  ['Hidden event field rejected', () => {
    const input = makeOrder();
    hide(input.events[0], 'to');
    assert.throws(() => simulateOrderHistory(input), /enumerable data fields/);
  }],
  ['Hidden event array index rejected', () => {
    const input = makeOrder();
    hide(input.events,'0');
    assert.throws(() => simulateOrderHistory(input), /enumerable event data/);
  }]
];
let completed = 0;
for (const [name, run] of cases) {
  run();
  completed++;
  console.log('PASS', completed, name);
}
assert.equal(completed, 8);
console.log('MWD_REMITTANCE_ENUMERABLE_BOUNDARY_OK: 8/8 synthetic checks');
