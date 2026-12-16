'use strict';
// Draft read contracts and immutable synthetic fixtures only.
// No actual coin, exchange, pricing, custody, ledger, network or monetary writes.
// Coin balance and conversion receipts require DIFFERENT resource grants.
// No integration into active application or authorization paths in this file.
const uuid = v => typeof v === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v) &&
  v !== '00000000-0000-0000-0000-000000000000';
const positive = v => Number.isSafeInteger(v) && v > 0;
const units = v => typeof v === 'string' && /^(0|[1-9][0-9]{0,24})$/.test(v);
const exact = (v,keys) => !!v && typeof v === 'object' &&
  [Object.prototype,null].includes(Object.getPrototypeOf(v)) &&
  Reflect.ownKeys(v).length === keys.length &&
  keys.every(k => Object.hasOwn(Object.getOwnPropertyDescriptor(v,k) || {},'value'));
const direction = v => v === 'digital_to_coin' || v === 'coin_to_digital';
const terminal = v => v === 'confirmed' || v === 'cancelled';

function validSyntheticCoinBalance(value) {
  try {
    return exact(value,['mode','asset','availableMinor','reservedMinor','totalMinor']) &&
      value.mode === 'sandbox' && value.asset === 'COIN_TEST' &&
      [value.availableMinor,value.reservedMinor,value.totalMinor].every(units) &&
      BigInt(value.availableMinor)+BigInt(value.reservedMinor) === BigInt(value.totalMinor);
  } catch { return false; }
}

function validSyntheticConversionReceipt(value,id) {
  try {
    // A historical, terminal conversion receipt is not a tradable quote,
    // settlement guarantee, current exchange rate or balance projection.
    return uuid(id) && exact(value,['mode','quoteId','direction','digitalMinor','coinMinor','state']) &&
      value.mode === 'sandbox' && value.quoteId === id && direction(value.direction) &&
      units(value.digitalMinor) && value.digitalMinor !== '0' &&
      units(value.coinMinor) && value.coinMinor !== '0' && terminal(value.state);
  } catch { return false; }
}

function createSyntheticCoinConversionStore({environment,coinRows,conversionRows} = {}) {
  if (environment !== 'synthetic' || !Array.isArray(coinRows) ||
      !Array.isArray(conversionRows) || coinRows.length > 256 ||
      conversionRows.length > 1024) throw Error('INVALID_SYNTHETIC_CONFIGURATION');
  const entries = new Map(), coinByRoot = new Map();
  const key = (kind,id) => JSON.stringify([kind,id]);
  function put(kind,id,row,value) {
    const resourceId = 'fixture:' + id, k = key(kind,resourceId);
    if (entries.has(k)) throw Error('DUPLICATE_SYNTHETIC_RESOURCE');
    const metadata = Object.freeze({environment:'synthetic',service:'lab',kind,
      resourceId,ownerRoot:row.ownerRoot,version:row.version,active:row.active});
    const payload = JSON.stringify({environment:'synthetic',source:'lab',kind,
      resourceId,ownerRoot:metadata.ownerRoot,resourceVersion:metadata.version,value});
    entries.set(k,Object.freeze({metadata,payload}));
    return resourceId;
  }
  const common = row => uuid(row.ownerRoot) && positive(row.version) &&
    typeof row.active === 'boolean';
  for (const row of coinRows) {
    if (!exact(row,['coinId','ownerRoot','version','active']) ||
        !uuid(row.coinId) || !common(row) || coinByRoot.has(row.ownerRoot))
      throw Error('INVALID_SYNTHETIC_COIN');
    const value = {mode:'sandbox',asset:'COIN_TEST',
      availableMinor:'5000',reservedMinor:'100',totalMinor:'5100'};
    if (!validSyntheticCoinBalance(value)) throw Error('INVALID_SYNTHETIC_PROJECTION');
    coinByRoot.set(row.ownerRoot,put('digital_coin',row.coinId,row,value));
  }
  for (const row of conversionRows) {
    if (!exact(row,['quoteId','ownerRoot','version','active','direction','state']) ||
        !uuid(row.quoteId) || !common(row) || !direction(row.direction) ||
        !terminal(row.state)) throw Error('INVALID_SYNTHETIC_CONVERSION');
    // Invented fixed minor units; not a published exchange rate.
    const value = {mode:'sandbox',quoteId:row.quoteId,direction:row.direction,
      digitalMinor:'100',coinMinor:'200',state:row.state};
    if (!validSyntheticConversionReceipt(value,row.quoteId))
      throw Error('INVALID_SYNTHETIC_PROJECTION');
    put('conversion',row.quoteId,row,value);
  }
  function lookup(scope,serviceKey) {
    if (!exact(scope,['environment',serviceKey,'kind','resourceId']) ||
        scope.environment !== 'synthetic' || scope[serviceKey] !== 'lab' ||
        !['digital_coin','conversion'].includes(scope.kind) ||
        typeof scope.resourceId !== 'string' || !scope.resourceId.startsWith('fixture:') ||
        !uuid(scope.resourceId.slice(8))) return null;
    return entries.get(key(scope.kind,scope.resourceId)) ?? null;
  }
  const resourceAuthority = Object.freeze({
    currentResource(scope) { return lookup(scope,'service')?.metadata ?? null; }
  });
  const fixtureStore = Object.freeze({
    read(scope) {
      const entry = lookup(scope,'source');
      return entry?.metadata.active === true ? entry.payload : null;
    }
  });
  function resolveOwnCoin(ownerRoot) {
    if (!uuid(ownerRoot)) return null;
    const id = coinByRoot.get(ownerRoot);
    return entries.get(key('digital_coin',id))?.metadata.active === true ? id : null;
  }
  // Internal ports only. Future composition must independently authorize each
  // read kind, check versions and derive coin selection from verified identity.
  return Object.freeze({resourceAuthority,fixtureStore,resolveOwnCoin});
}
module.exports = Object.freeze({validSyntheticCoinBalance,
  validSyntheticConversionReceipt,createSyntheticCoinConversionStore});
