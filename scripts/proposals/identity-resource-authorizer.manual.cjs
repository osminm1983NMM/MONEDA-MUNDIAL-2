'use strict';

// Isolated resource authorization proposal for synthetic fixtures only.
// Not a real authenticator, endpoint, production policy, or financial adapter.
// Never import into the app/gateway. No credentials, balances, SQL or network.
// readSnapshot must provide one consistent trusted snapshot of current state.
// A decision is NOT a reusable grant: real reads must enforce it atomically.
const fixture = v => typeof v === 'string' && /^fixture-[a-z0-9-]{1,64}$/.test(v);
const uuid = v => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const stamp = v => Number.isSafeInteger(v) && v >= 0;
const version = v => Number.isSafeInteger(v) && v > 0;
const envs = Object.freeze(['demo-synthetic','lab-synthetic']);
const actions = Object.freeze({
  wallet: Object.freeze(['READ_BALANCE','READ_ACCOUNT_HISTORY']),
  transfers: Object.freeze(['READ_OWN_ORDER'])
});
const deny = () => Object.freeze({ok:false,code:'REQUEST_REJECTED'});
const unavailable = () => Object.freeze({ok:false,code:'UNAVAILABLE'});
const exact = (v, keys) => !!v && typeof v === 'object' &&
  [Object.prototype,null].includes(Object.getPrototypeOf(v)) &&
  Reflect.ownKeys(v).length === keys.length &&
  keys.every(k => Object.hasOwn(Object.getOwnPropertyDescriptor(v,k) || {},'value'));
const identity = v => exact(v,['environment','issuer','subject']) &&
  envs.includes(v.environment) && v.issuer === 'urn:mwd:fixture:' + v.environment &&
  fixture(v.subject);
const same = (a,b) => identity(a) && identity(b) &&
  a.environment === b.environment && a.issuer === b.issuer && a.subject === b.subject;

function createSyntheticResourceAuthorizer({clock,readSnapshot}) {
  if (typeof clock !== 'function' || typeof readSnapshot !== 'function')
    throw new TypeError('Invalid fixture ports');

  // sessionId is supplied by a trusted synthetic server adapter, never
  // accepted as authentication evidence from a client.
  function authorizeFixture(context, request) {
    if (!exact(context,['sessionId']) || !fixture(context.sessionId) ||
        !exact(request,['environment','service','resourceId','action']) ||
        !envs.includes(request.environment) || !fixture(request.resourceId) ||
        !Object.hasOwn(actions,request.service) ||
        !actions[request.service].includes(request.action)) return deny();

    try {
      const q = Object.freeze({...request,sessionId:context.sessionId});
      const now = clock();
      if (!stamp(now)) return unavailable();
      const s = readSnapshot(q);
      if (!s || s.available !== true || !version(s.revision)) return unavailable();
      const {session,association,root,enrollment,resource} = s;
      if (!session || !association || !root || !enrollment || !resource) return deny();
      if (session.id !== q.sessionId || session.active !== true ||
          !identity(session.identity) || session.identity.environment !== q.environment ||
          session.audience !== 'urn:mwd:fixture:' + q.environment + ':' + q.service ||
          !stamp(session.issuedAt) || session.issuedAt > now ||
          !stamp(session.expiresAt) || now >= session.expiresAt ||
          !Array.isArray(session.scopes) || !session.scopes.includes(q.action)) return deny();

      if (association.active !== true || !same(association.identity,session.identity) ||
          !uuid(association.rootId) || !version(association.version) ||
          root.active !== true || root.id !== association.rootId ||
          !version(root.version)) return deny();

      // An explicit enrollment is mandatory; linking identities never creates it.
      // Fixture policy also binds the enrollment to the exact external identity
      // and association version, preventing old grants from silently reappearing.
      if (enrollment.active !== true || enrollment.rootId !== root.id ||
          !same(enrollment.identity,session.identity) ||
          enrollment.associationVersion !== association.version ||
          enrollment.environment !== q.environment || enrollment.service !== q.service ||
          enrollment.resourceId !== q.resourceId || !version(enrollment.version) ||
          !Array.isArray(enrollment.actions) || !enrollment.actions.includes(q.action)) return deny();

      if (resource.active !== true || resource.id !== q.resourceId ||
          resource.environment !== q.environment || resource.service !== q.service ||
          resource.ownerRootId !== root.id || !version(resource.version)) return deny();

      // No root IDs, account details or credential material in the result.
      // No monetary write, cross-account query or global history exists here.
      return Object.freeze({ok:true,code:'OK'});
    } catch { return unavailable(); }
  }
  return Object.freeze({authorizeFixture});
}
module.exports = Object.freeze({createSyntheticResourceAuthorizer});
