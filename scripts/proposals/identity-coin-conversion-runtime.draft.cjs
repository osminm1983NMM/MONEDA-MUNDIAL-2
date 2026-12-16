'use strict';
// Synthetic LAB composition only. No production routes, real credentials,
// exchange rates, settlement, ledger writes or network. Explicit grants
// are configured separately for each kind, never inferred from linking.
const {createSyntheticResourceAuthorizer} = require('./identity-resource-authorizer.draft.cjs');
const {createSyntheticFinancialRead} = require('./identity-financial-read.draft.cjs');
const {createSyntheticCoinConversionStore} = require('./identity-coin-conversion-read.draft.cjs');
const fixture = v => typeof v === 'string' && /^fixture:[A-Za-z0-9_-]{1,80}$/.test(v);
const uuid = v => typeof v === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v) &&
  v !== '00000000-0000-0000-0000-000000000000';
const positive = v => Number.isSafeInteger(v) && v > 0;
const time = v => Number.isSafeInteger(v) && v >= 0;
const kinds = Object.freeze(['digital_coin','conversion']);
const exact = (v,keys) => !!v && typeof v === 'object' &&
  [Object.prototype,null].includes(Object.getPrototypeOf(v)) &&
  Reflect.ownKeys(v).length === keys.length &&
  keys.every(k => Object.hasOwn(Object.getOwnPropertyDescriptor(v,k) || {},'value'));
const identity = (v,service) => exact(v,['environment','service','issuer','subject']) &&
  v.environment === 'synthetic' && v.service === service && fixture(v.issuer) && fixture(v.subject);
const actorKey = v => JSON.stringify([v.environment,v.service,v.issuer,v.subject]);
const grantKey = (actor,kind,resourceId) => JSON.stringify([actor,kind,resourceId]);
const deny = Object.freeze({ok:false,code:'DENIED'});
const unavailable = Object.freeze({ok:false,code:'UNAVAILABLE'});

function createSyntheticCoinConversionEnrollmentAuthority({environment,grants} = {}) {
  if (environment !== 'synthetic' || !Array.isArray(grants) || grants.length > 2048)
    throw Error('INVALID_SYNTHETIC_CONFIGURATION');
  const records = new Map();
  for (const row of grants) {
    if (!exact(row,['actor','peer','kind','id','root','actorAssociationVersion',
        'peerAssociationVersion','resourceVersion','version','expiresAtMs','active']) ||
        !identity(row.actor,'lab') || !identity(row.peer,'demo') ||
        !kinds.includes(row.kind) || !uuid(row.id) || !uuid(row.root) ||
        !positive(row.actorAssociationVersion) || !positive(row.peerAssociationVersion) ||
        !positive(row.resourceVersion) || !positive(row.version) ||
        !time(row.expiresAtMs) || typeof row.active !== 'boolean')
      throw Error('INVALID_SYNTHETIC_ENROLLMENT');
    const actor = actorKey(row.actor), resourceId = 'fixture:' + row.id;
    const key = grantKey(actor,row.kind,resourceId);
    if (records.has(key)) throw Error('DUPLICATE_SYNTHETIC_ENROLLMENT');
    records.set(key,Object.freeze({environment:'synthetic',actor,service:'lab',
      kind:row.kind,resourceId,operation:'read',root:row.root,
      actorAssociationVersion:row.actorAssociationVersion,
      peerAssociationVersion:row.peerAssociationVersion,
      resourceVersion:row.resourceVersion,version:row.version,
      expiresAtMs:row.expiresAtMs,active:row.active,peer:Object.freeze({...row.peer})}));
  }
  return Object.freeze({
    currentEnrollment(scope) {
      if (!exact(scope,['actor','service','kind','resourceId']) ||
          typeof scope.actor !== 'string' || scope.actor.length > 512 ||
          scope.service !== 'lab' || !kinds.includes(scope.kind) ||
          typeof scope.resourceId !== 'string' || !scope.resourceId.startsWith('fixture:') ||
          !uuid(scope.resourceId.slice(8))) return null;
      return records.get(grantKey(scope.actor,scope.kind,scope.resourceId)) ?? null;
    }
  });
}

function createSyntheticCoinConversionRuntime({environment,trust,repository,clock,
  coinRows,conversionRows,grants,maxBytes} = {}) {
  if (environment !== 'synthetic') throw Error('INVALID_SYNTHETIC_CONFIGURATION');
  const enrollmentAuthority = createSyntheticCoinConversionEnrollmentAuthority({environment,grants});
  const {resourceAuthority,fixtureStore,resolveOwnCoin} =
    createSyntheticCoinConversionStore({environment,coinRows,conversionRows});
  const authorizer = createSyntheticResourceAuthorizer({
    trust,repository,clock,enrollmentAuthority,resourceAuthority
  });
  const coin = createSyntheticFinancialRead({authorizer,fixtureStore,maxBytes,readKind:'digital_coin'});
  const conversion = createSyntheticFinancialRead({authorizer,fixtureStore,maxBytes,readKind:'conversion'});
  function readOwnCoin(request) {
    try {
      if (!exact(request,['context']) || !request.context ||
          typeof request.context !== 'object') return deny;
      const actor = trust.inspectCurrent(request.context,'lab','read_resource');
      if (!actor || actor.environment !== 'synthetic' || actor.service !== 'lab') return deny;
      const resourceId = repository.transact(tx => {
        const own = tx.getAssociation(actor);
        return own && positive(own.version) ? resolveOwnCoin(own.root) : null;
      });
      if (!resourceId) return deny;
      return coin.read({context:request.context,source:'lab',operation:'read',
        kind:'digital_coin',resourceId});
    } catch { return unavailable; }
  }
  function readOwnConversion(request) {
    try {
      if (!exact(request,['context','quoteId']) || !uuid(request.quoteId) ||
          !request.context || typeof request.context !== 'object') return deny;
      return conversion.read({context:request.context,source:'lab',operation:'read',
        kind:'conversion',resourceId:'fixture:' + request.quoteId});
    } catch { return unavailable; }
  }
  return Object.freeze({readOwnCoin,readOwnConversion});
}
module.exports = Object.freeze({createSyntheticCoinConversionRuntime,
  createSyntheticCoinConversionEnrollmentAuthority});
