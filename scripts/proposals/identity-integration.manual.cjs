'use strict';

// Synthetic composition only. Not an API, actual authenticator, financial
// service, or Android integration. Never import in production.
// Trusted fixture ports must be synchronous, non-reentrant and side-effect
// free during reads. This does NOT provide distributed atomicity.
const {createSyntheticLinkCoordinator} = require('./identity-link-coordinator.manual.cjs');
const {createSyntheticResourceAuthorizer} = require('./identity-resource-authorizer.manual.cjs');
const {createSyntheticSessionBoundary} = require('./identity-session-boundary.manual.cjs');
const fixture = v => typeof v === 'string' && /^fixture-[a-z0-9-]{1,64}$/.test(v);
const stamp = v => Number.isSafeInteger(v) && v >= 0;
const deny = () => Object.freeze({ok:false,code:'REQUEST_REJECTED'});
const unavailable = () => Object.freeze({ok:false,code:'UNAVAILABLE'});
const exact = (v,keys) => !!v && typeof v === 'object' &&
  [Object.prototype,null].includes(Object.getPrototypeOf(v)) &&
  Reflect.ownKeys(v).length === keys.length &&
  keys.every(k => Object.hasOwn(Object.getOwnPropertyDescriptor(v,k) || {},'value'));

function createSyntheticIdentityIntegration({clock,readSession,readConsent,readServiceSnapshot,maxAuthAgeMs}) {
  if (typeof readServiceSnapshot !== 'function') throw new TypeError('Missing fixture service port');
  const boundary = createSyntheticSessionBoundary();
  const retired = new Set();
  // Share one session source across linking and authorization; a trusted fixture
  // revocation event suppresses that identifier in this process immediately.
  function sessionPort(id) {
    if (retired.has(id)) return null;
    const s = readSession(id);
    return s && s.id === id ? structuredClone(s) : null;
  }
  const coordinator = createSyntheticLinkCoordinator({
    clock,readSession:sessionPort,readConsent,maxAuthAgeMs
  });
  const authorizer = createSyntheticResourceAuthorizer({
    clock,
    readSnapshot(q) {
      const service = readServiceSnapshot(q);
      if (!service || service.available !== true) return {available:false};
      const session = sessionPort(q.sessionId);
      const link = session && coordinator.lookupFixtureAssociation(session.identity);
      // Association/root come ONLY from the actual link repository, not from
      // service-supplied claims. Enrollment/resource remain independent ports.
      return {available:true,revision:service.revision,session,
        association:link?.association,root:link?.root,
        enrollment:service.enrollment,resource:service.resource};
    }
  });

  // Trusted server-side fixture entry point. A session identifier alone is
  // not authentication; the real adapter must be designed separately.
  function activateFixture(id) {
    if (!fixture(id)) return deny();
    try {
      const s = sessionPort(id), now = clock();
      if (!s || s.active !== true || !stamp(now) ||
          !stamp(s.expiresAt) || now >= s.expiresAt) return deny();
      return boundary.activateFixture({id,expiresAt:s.expiresAt,verified:true});
    } catch { return unavailable(); }
  }

  function withActiveSession(id,operation) {
    let ticket;
    try {
      const now = clock();
      const read = boundary.beginRead(now);
      if (!read.ok) return deny();
      ticket = read.ticket;
      if (ticket.sessionId !== id) return deny();
      const s = sessionPort(id);
      if (!s || s.active !== true || !stamp(s.expiresAt) || now >= s.expiresAt) return deny();
      const result = operation();
      if (!result.ok) return result;
      // Never return an obsolete success after a local account change.
      const after = clock();
      const current = sessionPort(id);
      if (!current || current.active !== true || !stamp(after) ||
          !stamp(current.expiresAt) || after >= current.expiresAt ||
          !boundary.acceptRead(ticket,after).ok) return deny();
      return result;
    } catch { return unavailable(); }
    finally { if (ticket) boundary.cancelRead(ticket); }
  }
  function prepareFixture(input) {
    if (!exact(input,['id','initiatorSession','secondarySession','consentRef','expiresAt'])) return deny();
    return withActiveSession(input.initiatorSession,()=>coordinator.prepareFixture(input));
  }
  function confirmFixture(input) {
    if (!exact(input,['id','operation','version','initiatorSession'])) return deny();
    return withActiveSession(input.initiatorSession,()=>coordinator.confirmFixture(input));
  }
  function authorizeReadFixture(context,request) {
    if (!exact(context,['sessionId'])) return deny();
    // Returns only an authorization marker, never a balance or order.
    // In a real server the actual resource read must share the transaction
    // and enforce current authorization; no reuse of this decision.
    return withActiveSession(context.sessionId,()=>authorizer.authorizeFixture(context,request));
  }
  function revokeFixture(id) {
    if (!fixture(id)) return deny();
    retired.add(id);
    return boundary.revokeFixture(id);
  }
  return Object.freeze({activateFixture,prepareFixture,confirmFixture,authorizeReadFixture,
    revokeFixture,closeLocal:boundary.closeLocal,counts:coordinator.counts});
}
module.exports = Object.freeze({createSyntheticIdentityIntegration});
