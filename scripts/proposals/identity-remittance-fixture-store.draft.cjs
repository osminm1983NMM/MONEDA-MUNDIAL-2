'use strict';
// Disposable immutable LAB remittance fixtures. Trusted internal harness only.
// No production imports, sockets, database, real customer records or writes.
// Ownership metadata is configured independently of enrollment grants.
// One instance is a fixed cut, not a live or durable resource authority.
const {validOrderStatus} = require('../../financial-sandbox/order-status-contract.cjs');
const uuid = v => typeof v === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v) &&
  v !== '00000000-0000-0000-0000-000000000000';
const positive = v => Number.isSafeInteger(v) && v > 0;
const exact = (v, keys) => !!v && typeof v === 'object' &&
  [Object.prototype,null].includes(Object.getPrototypeOf(v)) &&
  Reflect.ownKeys(v).length === keys.length &&
  keys.every(k => Object.hasOwn(Object.getOwnPropertyDescriptor(v,k) || {},'value'));
const states = Object.freeze(['funding_pending','funding_failed','funded',
  'payout_pending','payout_failed','paid','refund_pending','refunded']);
const acceptedAt = '2000-01-01T00:00:00.000Z'; // artificial fixed timestamp
const maxFixtures = 256;
function createSyntheticRemittanceFixtureStore({environment,rows} = {}) {
  if (environment !== 'synthetic' || !Array.isArray(rows) ||
      rows.length > maxFixtures) throw Error('INVALID_SYNTHETIC_CONFIGURATION');
  const entries = new Map();
  for (const row of rows) {
    if (!exact(row,['orderId','ownerRoot','version','active','status']) ||
        !uuid(row.orderId) || !uuid(row.ownerRoot) || !positive(row.version) ||
        typeof row.active !== 'boolean' || !states.includes(row.status)) {
      throw Error('INVALID_SYNTHETIC_FIXTURE');
    }
    const resourceId = 'fixture:' + row.orderId;
    if (entries.has(resourceId)) throw Error('DUPLICATE_SYNTHETIC_RESOURCE');
    const metadata = Object.freeze({environment:'synthetic',service:'lab',
      kind:'remittance',resourceId,ownerRoot:row.ownerRoot,
      version:row.version,active:row.active});
    // Only fixed invented amounts; never accept arbitrary financial payloads.
    const value = {mode:'sandbox',orderId:row.orderId,status:row.status,
      source:{currency:'USD',principalMinor:'1000',feeMinor:'100',totalMinor:'1100'},
      destination:{currency:'HNL',amountMinor:'25000'},acceptedAt};
    if (!validOrderStatus(value,row.orderId)) throw Error('INVALID_SYNTHETIC_PROJECTION');
    const payload = JSON.stringify({environment:'synthetic',source:'lab',
      kind:'remittance',resourceId,ownerRoot:metadata.ownerRoot,
      resourceVersion:metadata.version,value});
    entries.set(resourceId,Object.freeze({metadata,payload}));
  }
  // Reject foreign scopes before any lookup. No list or broad portfolio API.
  function lookup(scope, serviceKey) {
    if (!exact(scope,['environment',serviceKey,'kind','resourceId']) ||
        scope.environment !== 'synthetic' || scope[serviceKey] !== 'lab' ||
        scope.kind !== 'remittance' || typeof scope.resourceId !== 'string' ||
        !scope.resourceId.startsWith('fixture:') || !uuid(scope.resourceId.slice(8))) return null;
    return entries.get(scope.resourceId) ?? null;
  }
  const resourceAuthority = Object.freeze({
    currentResource(scope) {
      return lookup(scope,'service')?.metadata ?? null;
    }
  });
  const fixtureStore = Object.freeze({
    read(scope) {
      const entry = lookup(scope,'source');
      return entry?.metadata.active === true ? entry.payload : null;
    }
  });
  // These internal ports carry no client authority: the authorizer still
  // checks session, association, enrollment and exact resource ownership.
  return Object.freeze({resourceAuthority,fixtureStore});
}
module.exports = Object.freeze({createSyntheticRemittanceFixtureStore});
