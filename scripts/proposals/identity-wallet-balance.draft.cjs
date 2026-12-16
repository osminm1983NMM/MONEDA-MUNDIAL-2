'use strict';
// Isolated balance-only contract and fixture store. No ledger, production
// imports, credentials, provider calls, network, SQL or monetary writes.
// This is deliberately NOT the broad digital-coin portfolio response.
const uuid = v => typeof v === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v) &&
  v !== '00000000-0000-0000-0000-000000000000';
const positive = v => Number.isSafeInteger(v) && v > 0;
const units = v => typeof v === 'string' && /^(0|[1-9][0-9]{0,24})$/.test(v);
const exact = (v,keys) => !!v && typeof v === 'object' &&
  [Object.prototype,null].includes(Object.getPrototypeOf(v)) &&
  Reflect.ownKeys(v).length === keys.length &&
  keys.every(k => Object.hasOwn(Object.getOwnPropertyDescriptor(v,k) || {},'value'));

function validSyntheticWalletBalance(value) {
  try {
    if (!exact(value,['mode','asset','availableMinor','reservedMinor','totalMinor']) ||
        value.mode !== 'sandbox' || value.asset !== 'DIGITAL_TEST' ||
        ![value.availableMinor,value.reservedMinor,value.totalMinor].every(units)) return false;
    return BigInt(value.availableMinor)+BigInt(value.reservedMinor) === BigInt(value.totalMinor);
  } catch { return false; }
}

function createSyntheticWalletBalanceStore({environment,rows} = {}) {
  if (environment !== 'synthetic' || !Array.isArray(rows) || rows.length > 256)
    throw Error('INVALID_SYNTHETIC_CONFIGURATION');
  const entries = new Map(), roots = new Map();
  for (const row of rows) {
    if (!exact(row,['walletId','ownerRoot','version','active']) ||
        !uuid(row.walletId) || !uuid(row.ownerRoot) || !positive(row.version) ||
        typeof row.active !== 'boolean') throw Error('INVALID_SYNTHETIC_WALLET');
    const resourceId = 'fixture:' + row.walletId;
    // This narrow prototype has exactly one synthetic wallet per root.
    if (entries.has(resourceId) || roots.has(row.ownerRoot))
      throw Error('DUPLICATE_SYNTHETIC_WALLET');
    roots.set(row.ownerRoot,resourceId);
    const metadata = Object.freeze({environment:'synthetic',service:'lab',
      kind:'wallet',resourceId,ownerRoot:row.ownerRoot,version:row.version,active:row.active});
    // Fixed invented units only. No arbitrary account balances accepted.
    const value = {mode:'sandbox',asset:'DIGITAL_TEST',
      availableMinor:'1000',reservedMinor:'200',totalMinor:'1200'};
    if (!validSyntheticWalletBalance(value)) throw Error('INVALID_SYNTHETIC_PROJECTION');
    const payload = JSON.stringify({environment:'synthetic',source:'lab',
      kind:'wallet',resourceId,ownerRoot:metadata.ownerRoot,resourceVersion:metadata.version,value});
    entries.set(resourceId,Object.freeze({metadata,payload}));
  }
  function lookup(scope,serviceKey) {
    if (!exact(scope,['environment',serviceKey,'kind','resourceId']) ||
        scope.environment !== 'synthetic' || scope[serviceKey] !== 'lab' ||
        scope.kind !== 'wallet' || typeof scope.resourceId !== 'string' ||
        !scope.resourceId.startsWith('fixture:') || !uuid(scope.resourceId.slice(8))) return null;
    return entries.get(scope.resourceId) ?? null;
  }
  const resourceAuthority = Object.freeze({
    currentResource(scope) { return lookup(scope,'service')?.metadata ?? null; }
  });
  const fixtureStore = Object.freeze({
    read(scope) {
      const row = lookup(scope,'source');
      return row?.metadata.active === true ? row.payload : null;
    }
  });
  // Trusted harness only. No public account selector, no COIN_TEST,
  // conversion history, redemption, aggregate balances or write operations.
  // Future read bridge must resolve the wallet ID server-side and check
  // the exact ownership, scope, grant and versions before/after each read.
  function resolveOwnWallet(ownerRoot) {
    if (!uuid(ownerRoot)) return null;
    const resourceId = roots.get(ownerRoot);
    return entries.get(resourceId)?.metadata.active === true ? resourceId : null;
  }
  return Object.freeze({resourceAuthority,fixtureStore,resolveOwnWallet});
}
module.exports = Object.freeze({validSyntheticWalletBalance,createSyntheticWalletBalanceStore});
