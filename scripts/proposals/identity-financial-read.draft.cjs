'use strict';
// Synthetic financial read bridge; not imported by the live gateway or APK.
// No provider, bearer, network, account records, monetary write or enrollment.
// A trusted harness supplies only artificial resources and the authorizer.
// Production must bind the authorization and real resource read transactionally.
const {validOrderStatus} = require('../../financial-sandbox/order-status-contract.cjs');
const {validSyntheticWalletBalance} = require('./identity-wallet-balance.draft.cjs');
const {validSyntheticCoinBalance,validSyntheticConversionReceipt} = require('./identity-coin-conversion-read.draft.cjs');
const fixture = v => typeof v === 'string' && /^fixture:[A-Za-z0-9_-]{1,80}$/.test(v);
const uuid = v => typeof v === 'string' && v.length === 36 && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
// Only one exact read kind per bridge. Coin and terminal conversion receipt
// reads require separate synthetic grants. No broad portfolio, DEMO or writes.
// Remittance remains the default. Not an approval for production.
const sourceOk = v => v === 'lab';
const fail = code => Object.freeze({ok:false,code});
const exact = (v,keys) => !!v && typeof v === 'object' &&
  [Object.prototype,null].includes(Object.getPrototypeOf(v)) &&
  Reflect.ownKeys(v).length === keys.length &&
  keys.every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return !!d&&d.enumerable===true&&Object.hasOwn(d,'value');});
function freeze(value) {
  if (value !== null && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

function createSyntheticFinancialRead({authorizer,fixtureStore,maxBytes,readKind='remittance'} = {}) {
  if (!['wallet','remittance','digital_coin','conversion'].includes(readKind) || typeof authorizer?.inspectReadBinding !== 'function' || typeof fixtureStore?.read !== 'function' ||
      !Number.isSafeInteger(maxBytes) || maxBytes < 1 || maxBytes > 1024*1024+1024) {
    throw Error('INVALID_SYNTHETIC_CONFIGURATION');
  }
  const readFixture = fixtureStore.read.bind(fixtureStore);
  const inspect = authorizer.inspectReadBinding.bind(authorizer);
  // Authorization decisions are never cached. Both checks use the same
  // opaque context and exact scope. A revoked/expired grant closes the read.
  const bindingKeys = ['actor','session','root','actorAssociationVersion','peer',
    'peerAssociationVersion','grantVersion','resourceVersion','grantExpiresAtMs',
    'source','kind','resourceId'];
  function binding(scope) {
    const decision = inspect(scope);
    const b = decision?.binding;
    if (decision?.allowed !== true || decision.code !== 'SYNTHETIC_READ_ONLY' ||
        !exact(b,bindingKeys) || b.source !== scope.source || b.kind !== scope.kind ||
        b.resourceId !== scope.resourceId || !uuid(b.root) ||
        !['actor','session','peer'].every(k => typeof b[k] === 'string' && b[k].length > 0) ||
        !['actorAssociationVersion','peerAssociationVersion','grantVersion','resourceVersion']
          .every(k => Number.isSafeInteger(b[k]) && b[k] > 0) ||
        !Number.isSafeInteger(b.grantExpiresAtMs) || b.grantExpiresAtMs < 0) return null;
    return Object.freeze({...b});
  }

  function read({context,source,operation,kind,resourceId} = {}) {
    try {
      if (!sourceOk(source) || operation !== 'read' ||
          kind !== readKind || !fixture(resourceId)) return fail('DENIED');
      const scope = Object.freeze({context,source,operation,kind,resourceId});
      const before = binding(scope);
      if (!before) return fail('DENIED');
      // Each fixture maps to a nonzero synthetic UUID. Wallet IDs are
      // resolved by trusted server-side composition, not the app.
      const fixtureId = resourceId.slice(8);
      if (!uuid(fixtureId) || fixtureId === '00000000-0000-0000-0000-000000000000') return fail('DENIED');
      const raw = readFixture(Object.freeze({environment:'synthetic',source,kind,resourceId}));
      // The trusted fixture store returns bounded JSON text, never promises,
      // mutable objects, real API responses or data from a hosted database.
      if (typeof raw !== 'string' || raw.length===0 || raw.length > maxBytes ||
          Buffer.byteLength(raw,'utf8') > maxBytes || /[^\x20-\x7e]/.test(raw)) return fail('UNAVAILABLE');
      const envelope = JSON.parse(raw);
      // Fixture producers use JSON.stringify. Reject ambiguous duplicate
      // keys, alternate escapes and noncanonical whitespace before reading.
      if (JSON.stringify(envelope)!==raw) return fail('UNAVAILABLE');
      if (!exact(envelope,['environment','source','kind','resourceId','ownerRoot','resourceVersion','value']) ||
          envelope.environment !== 'synthetic' || envelope.source !== source ||
          envelope.kind !== kind || envelope.resourceId !== resourceId ||
          envelope.ownerRoot !== before.root || envelope.resourceVersion !== before.resourceVersion) return fail('UNAVAILABLE');
      const value = envelope.value;
      const valid = kind === 'wallet' ? validSyntheticWalletBalance(value) :
        kind === 'digital_coin' ? validSyntheticCoinBalance(value) :
        kind === 'conversion' ? validSyntheticConversionReceipt(value,fixtureId) :
        validOrderStatus(value,fixtureId);
      if (!valid) {
        return fail('UNAVAILABLE');
      }
      // Recheck after parsing and before releasing the isolated projection.
      // The synchronous fixture design has no claim of distributed atomicity.
      const after = binding(scope);
      if (!after || !bindingKeys.every(k => after[k] === before[k])) return fail('DENIED');
      return freeze({ok:true,mode:'synthetic',kind,value});
    } catch { return fail('UNAVAILABLE'); }
  }
  return Object.freeze({read});
}
module.exports = Object.freeze({createSyntheticFinancialRead});
