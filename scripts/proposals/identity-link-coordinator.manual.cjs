'use strict';

// Isolated DEMO/LAB fixture coordinator. No real credential verification,
// endpoints, networking, SQL, balances, or production imports.
// All ports are synchronous trusted fixture providers, never client inputs.
const { createSyntheticLinkRepository } = require('./identity-link-repository.manual.cjs');
const { planAssociation } = require('./identity-link-policy.manual.cjs');
const fixture = x => typeof x === 'string' && /^fixture-[a-z0-9-]{1,64}$/.test(x);
const stamp = x => Number.isSafeInteger(x) && x >= 0;
const reject = () => Object.freeze({ok:false,code:'REQUEST_REJECTED'});
const unavailable = () => Object.freeze({ok:false,code:'UNAVAILABLE'});
const sameIdentity = (a,b) => a && b && a.environment === b.environment &&
  a.issuer === b.issuer && a.subject === b.subject;
const record = (v, keys) => !!v && typeof v === 'object' &&
  [Object.prototype,null].includes(Object.getPrototypeOf(v)) &&
  Reflect.ownKeys(v).length === keys.length &&
  keys.every(k => Object.hasOwn(Object.getOwnPropertyDescriptor(v,k) || {},'value'));

function createSyntheticLinkCoordinator({clock, readSession, readConsent, maxAuthAgeMs}) {
  if (![clock,readSession,readConsent].every(f => typeof f === 'function') ||
      !stamp(maxAuthAgeMs) || maxAuthAgeMs === 0) throw new TypeError('Invalid fixture ports');
  const repo = createSyntheticLinkRepository();
  const prepared = new Map();

  function verifyPair(spec, now) {
    if (!stamp(now)) throw new Error('Invalid fixture clock');
    const a = readSession(spec.initiatorSession);
    const b = readSession(spec.secondarySession);
    const c = readConsent(spec.consentRef);
    const active = (s,id) => s && s.id === id && s.active === true &&
      stamp(s.authenticatedAt) && s.authenticatedAt <= now &&
      now-s.authenticatedAt <= maxAuthAgeMs && stamp(s.expiresAt) &&
      now < s.expiresAt;
    if (!active(a,spec.initiatorSession) || !active(b,spec.secondarySession) ||
        !c || c.id !== spec.consentRef || c.active !== true ||
        c.intentId !== spec.id || c.initiatorSession !== spec.initiatorSession ||
        c.secondarySession !== spec.secondarySession ||
        !sameIdentity(c.a,a.identity) || !sameIdentity(c.b,b.identity) ||
        !stamp(c.expiresAt) || !stamp(c.grantedAt) || c.grantedAt > now ||
        now >= c.expiresAt || now >= spec.expiresAt ||
        !planAssociation({a:a.identity,b:b.identity,rootA:null,rootB:null}).ok) return null;
    return {a:structuredClone(a.identity),b:structuredClone(b.identity),
      proofExpiresAt:Math.min(a.expiresAt,b.expiresAt,c.expiresAt,spec.expiresAt)};
  }

  function prepareFixture(input) {
    if (!record(input,['id','initiatorSession','secondarySession','consentRef','expiresAt']) ||
        ![input.id,input.initiatorSession,input.secondarySession,input.consentRef].every(fixture) ||
        input.initiatorSession === input.secondarySession ||
        !stamp(input.expiresAt) || prepared.has(input.id)) return reject();
    try {
      const spec = structuredClone(input), now = clock();
      const pair = verifyPair(spec,now);
      if (!pair) return reject();
      const result = repo.seedFixture({...spec,...pair});
      if (!result.ok) return result;
      prepared.set(spec.id,{...spec,...pair});
      return result;
    } catch { return unavailable(); }
  }

  function confirmFixture(input) {
    // The caller cannot supply active flags, consent, identity, or clock.
    // This is still an internal fixture entry point, not a client API.
    if (!record(input,['id','operation','version','initiatorSession']) ||
        ![input.id,input.operation,input.initiatorSession].every(fixture) ||
        !Number.isSafeInteger(input.version) || input.version < 1) return reject();
    const row = prepared.get(input.id);
    if (!row || row.initiatorSession !== input.initiatorSession) return reject();
    try {
      const now = clock(), pair = verifyPair(row,now);
      if (!pair || now >= row.proofExpiresAt ||
          !sameIdentity(row.a,pair.a) || !sameIdentity(row.b,pair.b)) return reject();
      return repo.confirmFixture({id:row.id,operation:input.operation,version:input.version,
        initiatorSession:row.initiatorSession,secondarySession:row.secondarySession,
        consentRef:row.consentRef,now,initiatorActive:true,secondaryActive:true});
    } catch { return unavailable(); }
  }
  // Internal fixture composition port; no client or network exposure.
  return Object.freeze({prepareFixture,confirmFixture,counts:repo.counts,
    lookupFixtureAssociation:repo.lookupFixtureAssociation});
}
module.exports = Object.freeze({createSyntheticLinkCoordinator});
