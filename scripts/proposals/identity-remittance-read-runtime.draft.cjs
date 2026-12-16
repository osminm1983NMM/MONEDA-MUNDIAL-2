'use strict';
// Internal, synthetic-only composition. No app/gateway import, credentials,
// network, SQL, financial writes or production settings. Fixed fixture cut.
// Caller supplies the same trusted identity context and repository used by
// the linking coordinator. Explicit grants are separate from linking.
const {createSyntheticResourceAuthorizer} = require('./identity-resource-authorizer.draft.cjs');
const {createSyntheticFinancialRead} = require('./identity-financial-read.draft.cjs');
const {createSyntheticRemittanceFixtureStore} = require('./identity-remittance-fixture-store.draft.cjs');
const fixture = v => typeof v === 'string' && /^fixture:[A-Za-z0-9_-]{1,80}$/.test(v);
const uuid = v => typeof v === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v) &&
  v !== '00000000-0000-0000-0000-000000000000';
const positive = v => Number.isSafeInteger(v) && v > 0;
const time = v => Number.isSafeInteger(v) && v >= 0;
const exact = (v, keys) => !!v && typeof v === 'object' &&
  [Object.prototype,null].includes(Object.getPrototypeOf(v)) &&
  Reflect.ownKeys(v).length === keys.length &&
  keys.every(k => Object.hasOwn(Object.getOwnPropertyDescriptor(v,k) || {},'value'));
const identity = (v,service) => exact(v,['environment','service','issuer','subject']) &&
  v.environment === 'synthetic' && v.service === service &&
  fixture(v.issuer) && fixture(v.subject);
const actorKey = v => JSON.stringify([v.environment,v.service,v.issuer,v.subject]);
const grantKey = (actor,resourceId) => JSON.stringify([actor,resourceId]);
const deny = Object.freeze({ok:false,code:'DENIED'});
const unavailable = Object.freeze({ok:false,code:'UNAVAILABLE'});

function createSyntheticRemittanceEnrollmentAuthority({environment,grants} = {}) {
  if (environment !== 'synthetic' || !Array.isArray(grants) || grants.length > 1024)
    throw Error('INVALID_SYNTHETIC_CONFIGURATION');
  const records = new Map();
  for (const row of grants) {
    if (!exact(row,['actor','peer','orderId','root','actorAssociationVersion',
        'peerAssociationVersion','resourceVersion','version','expiresAtMs','active']) ||
        !identity(row.actor,'lab') || !identity(row.peer,'demo') ||
        !uuid(row.orderId) || !uuid(row.root) || !positive(row.actorAssociationVersion) ||
        !positive(row.peerAssociationVersion) || !positive(row.resourceVersion) ||
        !positive(row.version) || !time(row.expiresAtMs) || typeof row.active !== 'boolean')
      throw Error('INVALID_SYNTHETIC_ENROLLMENT');
    const actor = actorKey(row.actor), resourceId = 'fixture:' + row.orderId;
    const key = grantKey(actor,resourceId);
    if (records.has(key)) throw Error('DUPLICATE_SYNTHETIC_ENROLLMENT');
    records.set(key,Object.freeze({environment:'synthetic',actor,service:'lab',
      kind:'remittance',resourceId,operation:'read',root:row.root,
      actorAssociationVersion:row.actorAssociationVersion,
      peerAssociationVersion:row.peerAssociationVersion,
      resourceVersion:row.resourceVersion,version:row.version,
      expiresAtMs:row.expiresAtMs,active:row.active,peer:Object.freeze({...row.peer})}));
  }
  return Object.freeze({
    currentEnrollment(scope) {
      if (!exact(scope,['actor','service','kind','resourceId']) ||
          typeof scope.actor !== 'string' || scope.actor.length > 512 ||
          scope.service !== 'lab' || scope.kind !== 'remittance' ||
          typeof scope.resourceId !== 'string' || !scope.resourceId.startsWith('fixture:') ||
          !uuid(scope.resourceId.slice(8))) return null;
      return records.get(grantKey(scope.actor,scope.resourceId)) ?? null;
    }
  });
}

function createSyntheticRemittanceReadRuntime({environment,trust,repository,clock,
  rows,grants,maxBytes} = {}) {
  if (environment !== 'synthetic') throw Error('INVALID_SYNTHETIC_CONFIGURATION');
  const enrollmentAuthority = createSyntheticRemittanceEnrollmentAuthority({environment,grants});
  const {resourceAuthority,fixtureStore} =
    createSyntheticRemittanceFixtureStore({environment,rows});
  const authorizer = createSyntheticResourceAuthorizer({
    trust,repository,clock,enrollmentAuthority,resourceAuthority
  });
  const bridge = createSyntheticFinancialRead({authorizer,fixtureStore,maxBytes});
  // Only the authenticated own-order read is exposed to the trusted harness.
  // No raw fixture store, root, enrollment or authorization binding escapes.
  function readOwnOrder(request) {
    try {
      if (!exact(request,['context','orderId']) || !uuid(request.orderId) ||
          !request.context || typeof request.context !== 'object') return deny;
      return bridge.read({context:request.context,source:'lab',operation:'read',
        kind:'remittance',resourceId:'fixture:' + request.orderId});
    } catch { return unavailable; }
  }
  return Object.freeze({readOwnOrder});
}
module.exports = Object.freeze({createSyntheticRemittanceReadRuntime,
  createSyntheticRemittanceEnrollmentAuthority});
