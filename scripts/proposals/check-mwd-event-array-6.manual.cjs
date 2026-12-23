'use strict';
// Proposed isolated regressions. Place beside the patched lifecycle module.
// Run only after explicit owner authorization; no network, database or APK.
if (process.argv.length !== 3 || process.argv[2] !== 'MWD_EVENT_ARRAY_6_AUTHORIZED') {
  console.error('Explicit authorization required. No checks executed.');
  process.exit(2);
}
const assert = require('node:assert/strict');
const {simulateOrderHistory: review} = require('./mwd-remittance-order-lifecycle.manual.cjs');
const now = 1800000000000;
const id = 'demo-aaaaaaaaaaaaaaaa';
const quote = {mode:'SYNTHETIC',sourceCountry:'US',destinationCountry:'HN',sourceCurrency:'USD',destinationCurrency:'HNL',principalMinor:'10000',feeMinor:'200',totalMinor:'10200',destinationMinor:'250000',expiresAtMs:now+60000};
const order = {mode:'SYNTHETIC',orderId:id,beneficiaryRef:'demo-bbbbbbbbbbbbbbbb',quote,createdAtMs:now};
const confirmed = {mode:'SYNTHETIC',eventId:'demo-0000000000000001',orderId:id,to:'CONFIRMED',atMs:now+1000};
const history = events => review({...order,events});
const cases = [
  ['ordinary array and exact replay', () => {
    const r = history([confirmed,confirmed]);
    assert.equal(r.state,'CONFIRMED'); assert.equal(r.uniqueEvents,1);
    assert.equal(r.settlementAuthorized,false);
  }],
  ['sparse array rejected', () => assert.throws(() => history(Array(1)),TypeError)],
  ['accessor rejected without invocation', () => {
    let calls=0; const events=[];
    Object.defineProperty(events,'0',{get(){calls++; return confirmed;}});
    assert.throws(() => history(events),TypeError); assert.equal(calls,0);
  }],
  ['custom iterator rejected without invocation', () => {
    let calls=0; const events=[confirmed];
    events[Symbol.iterator]=function*(){calls++; yield confirmed;};
    assert.throws(() => history(events),TypeError); assert.equal(calls,0);
  }],
  ['additional property rejected', () => {
    const events=[confirmed]; events.extra=true;
    assert.throws(() => history(events),TypeError);
  }],
  ['custom array prototype rejected', () => {
    const events=[confirmed]; Object.setPrototypeOf(events,Object.create(Array.prototype));
    assert.throws(() => history(events),TypeError);
  }]
];
for (const [label,check] of cases) {check(); console.log('PASS '+label);}
console.log('PASS 6 synthetic event-array regressions only. No live authority or APK acceptance.');
