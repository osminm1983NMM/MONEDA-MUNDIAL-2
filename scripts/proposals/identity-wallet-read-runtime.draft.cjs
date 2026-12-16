'use strict';
// Internal, synthetic-only composition. No app/gateway import, credentials,
// network, SQL, financial writes or production settings. Fixed fixture cut.
// Caller supplies the same trusted identity context and repository used by
// the linking coordinator. Explicit grants are separate from linking.
const {createSyntheticResourceAuthorizer} = require('./identity-resource-authorizer.draft.cjs');
const {createSyntheticFinancialRead} = require('./identity-financial-read.draft.cjs');
const {createSyntheticWalletBalanceStore} = require('./identity-wallet-balance.draft.cjs');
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

function createSyntheticWalletEnrollmentAuthority({environment,grants} = {}) {
  if (environment !== 'synthetic' || !Array.isArray(grants) || grants.length > 1024)
    throw Error('INVALID_SYNTHETIC_CONFIGURATION');
  const records = new Map();
  for (const row of grants) {
    if (!exact(row,['actor','peer','walletId','root','actorAssociationVersion',
        'peerAssociationVersion','resourceVersion','version','expiresAtMs','active']) ||
        !identity(row.actor,'lab') || !identity(row.peer,'demo') ||
        !uuid(row.walletId) || !uuid(row.root) || !positive(row.actorAssociationVersion) ||
        !positive(row.peerAssociationVersion) || !positive(row.resourceVersion) ||
        !positive(row.version) || !time(row.expiresAtMs) || typeof row.active !== 'boolean')
      throw Error('INVALID_SYNTHETIC_ENROLLMENT');
    const actor = actorKey(row.actor), resourceId = 'fixture:' + row.walletId;
    const key = grantKey(actor,resourceId);
    if (records.has(key)) throw Error('DUPLICATE_SYNTHETIC_ENROLLMENT');
    records.set(key,Object.freeze({environment:'synthetic',actor,service:'lab',
      kind:'wallet',resourceId,operation:'read',root:row.root,
      actorAssociationVersion:row.actorAssociationVersion,
      peerAssociationVersion:row.peerAssociationVersion,
      resourceVersion:row.resourceVersion,version:row.version,
      expiresAtMs:row.expiresAtMs,active:row.active,peer:Object.freeze({...row.peer})}));
  }
  return Object.freeze({
    currentEnrollment(scope) {
      if (!exact(scope,['actor','service','kind','resourceId']) ||
          typeof scope.actor !== 'string' || scope.actor.length > 512 ||
          scope.service !== 'lab' || scope.kind !== 'wallet' ||
          typeof scope.resourceId !== 'string' || !scope.resourceId.startsWith('fixture:') ||
          !uuid(scope.resourceId.slice(8))) return null;
      return records.get(grantKey(scope.actor,scope.resourceId)) ?? null;
    }
  });
}

function createSyntheticWalletReadRuntime({environment,trust,repository,clock,
  rows,grants,maxBytes} = {}) {
  if (environment !== 'synthetic') throw Error('INVALID_SYNTHETIC_CONFIGURATION');
  const enrollmentAuthority = createSyntheticWalletEnrollmentAuthority({environment,grants});
  const {resourceAuthority,fixtureStore,resolveOwnWallet} =
    createSyntheticWalletBalanceStore({environment,rows});
  const authorizer = createSyntheticResourceAuthorizer({
    trust,repository,clock,enrollmentAuthority,resourceAuthority
  });
  const bridge = createSyntheticFinancialRead({authorizer,fixtureStore,maxBytes,readKind:'wallet'});
  // Wallet selection is derived exclusively from current verified identity
  // and its current association. The caller cannot provide an account ID.
  function readOwnBalance(request) {
    try {
      if (!exact(request,['context']) || !request.context ||
          typeof request.context !== 'object') return deny;
      const actor = trust.inspectCurrent(request.context,'lab','read_resource');
      if (!actor || actor.environment !== 'synthetic' || actor.service !== 'lab') return deny;
      const resourceId = repository.transact(tx => {
        const own = tx.getAssociation(actor);
        return own && positive(own.version) ? resolveOwnWallet(own.root) : null;
      });
      if (!resourceId) return deny;
      return bridge.read({context:request.context,source:'lab',operation:'read',
        kind:'wallet',resourceId});
    } catch { return unavailable; }
  }
  return Object.freeze({readOwnBalance});
}
module.exports = Object.freeze({createSyntheticWalletReadRuntime,
  createSyntheticWalletEnrollmentAuthority});
