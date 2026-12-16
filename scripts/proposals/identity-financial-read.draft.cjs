'use strict';
// Synthetic financial read bridge; not imported by the live gateway or APK.
// No provider, bearer, network, account records, monetary write or enrollment.
// A trusted harness supplies only artificial resources and the authorizer.
// Production must bind the authorization and real resource read transactionally.
const {validOrderStatus} = require('../../financial-sandbox/order-status-contract.cjs');
const fixture = v => typeof v === 'string' && /^fixture:[A-Za-z0-9_-]{1,80}$/.test(v);
const uuid = v => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
// Narrow to the intersection with identity-financial-boundary.manual.cjs.
// Wallet READ_BALANCE does not authorize the full portfolio (including
// conversions). Digital coin and DEMO scope remain unapproved here.
// Reintroduce them only with an explicit projection and scope contract.
const sourceOk = v => v === 'lab';
const fail = code => Object.freeze({ok:false,code});
const exact = (v,keys) => v !== null && typeof v === 'object' && !Array.isArray(v) &&
  Object.keys(v).length === keys.length && keys.every(k=>Object.hasOwn(v,k));
function freeze(value) {
  if (value !== null && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

function createSyntheticFinancialRead({authorizer,fixtureStore,maxBytes} = {}) {
  if (typeof authorizer?.authorize !== 'function' || typeof fixtureStore?.read !== 'function' ||
      !Number.isSafeInteger(maxBytes) || maxBytes < 1 || maxBytes > 1024*1024+1024) {
    throw Error('INVALID_SYNTHETIC_CONFIGURATION');
  }
  const readFixture = fixtureStore.read.bind(fixtureStore);
  const authorize = authorizer.authorize.bind(authorizer);
  // Authorization decisions are never cached. Both checks use the same
  // opaque context and exact scope. A revoked/expired grant closes the read.
  function allowed(scope) {
    const decision = authorize(scope);
    return decision?.allowed === true && decision.code === 'SYNTHETIC_READ_ONLY';
  }

  function read({context,source,operation,kind,resourceId} = {}) {
    try {
      if (!sourceOk(source) || operation !== 'read' ||
          kind !== 'remittance' || !fixture(resourceId)) return fail('DENIED');
      const scope = Object.freeze({context,source,operation,kind,resourceId});
      if (!allowed(scope)) return fail('DENIED');
      // A remittance fixture has a one-to-one mapping to its synthetic UUID.
      // The request cannot nominate a different order ID inside the payload.
      const orderId = resourceId.slice(8);
      if (!uuid(orderId)) return fail('DENIED');
      const raw = readFixture(Object.freeze({environment:'synthetic',source,kind,resourceId}));
      // The trusted fixture store returns bounded JSON text, never promises,
      // mutable objects, real API responses or data from a hosted database.
      if (typeof raw !== 'string' || raw.length > maxBytes ||
          Buffer.byteLength(raw,'utf8') > maxBytes) return fail('UNAVAILABLE');
      const envelope = JSON.parse(raw);
      if (!exact(envelope,['environment','source','kind','resourceId','value']) ||
          envelope.environment !== 'synthetic' || envelope.source !== source ||
          envelope.kind !== kind || envelope.resourceId !== resourceId) return fail('UNAVAILABLE');
      const value = envelope.value;
      if (!validOrderStatus(value,orderId)) {
        return fail('UNAVAILABLE');
      }
      // Recheck after parsing and before releasing the isolated projection.
      // The synchronous fixture design has no claim of distributed atomicity.
      if (!allowed(scope)) return fail('DENIED');
      return freeze({ok:true,mode:'synthetic',kind,value});
    } catch { return fail('UNAVAILABLE'); }
  }
  return Object.freeze({read});
}
module.exports = Object.freeze({createSyntheticFinancialRead});
