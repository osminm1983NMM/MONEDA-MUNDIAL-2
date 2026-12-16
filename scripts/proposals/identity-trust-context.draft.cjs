'use strict';
// Synthetic-only draft. No real credential, provider SDK, JWT parser, network,
// database or application import. The injected authority is trusted test-harness
// infrastructure, not a client callback. This is NOT production authentication.
const services = Object.freeze(['demo', 'lab']);
const purposes = Object.freeze(['begin_link', 'attach_proof', 'confirm_link', 'read_link', 'cancel_link', 'revoke_link', 'read_resource']);
const positive = x => Number.isSafeInteger(x) && x > 0;
const timestamp = x => Number.isSafeInteger(x) && x >= 0;
const syntheticId = x => typeof x === 'string' && /^fixture:[a-zA-Z0-9_-]{1,80}$/.test(x);
const own = (o,k) => Object.prototype.hasOwnProperty.call(o,k);

function createSyntheticTrustContext({authority, policy, clock} = {}) {
  if (typeof authority?.resolveFixture !== 'function' ||
      typeof authority?.currentSession !== 'function' || typeof clock !== 'function' ||
      !positive(policy?.maxAuthAgeMs) || !positive(policy?.maxContextAgeMs)) {
    throw Error('INVALID_SYNTHETIC_CONFIGURATION');
  }
  // Capture explicit policy; no shared issuer/audience defaults.
  const rules = Object.create(null);
  for (const service of services) {
    const rule = policy?.services?.[service];
    if (!syntheticId(rule?.issuer) || !syntheticId(rule?.audience)) {
      throw Error('INVALID_SYNTHETIC_POLICY');
    }
    rules[service] = Object.freeze({issuer:rule.issuer,audience:rule.audience});
  }
  if (rules.demo.issuer === rules.lab.issuer || rules.demo.audience === rules.lab.audience) {
    throw Error('SYNTHETIC_SERVICE_BOUNDARY_REQUIRED');
  }
  const maxAuthAgeMs = policy.maxAuthAgeMs;
  const maxContextAgeMs = policy.maxContextAgeMs;
  const resolve = authority.resolveFixture.bind(authority);
  const current = authority.currentSession.bind(authority);
  const issued = new WeakMap();

  function validFacts(facts, service, now) {
    if (!facts || !own(rules,service) || !timestamp(now)) return false;
    const rule = rules[service];
    return facts.environment === 'synthetic' && facts.service === service &&
      facts.issuer === rule.issuer && facts.audience === rule.audience &&
      syntheticId(facts.subject) && syntheticId(facts.sessionId) &&
      facts.active === true && timestamp(facts.sessionVersion) &&
      timestamp(facts.authenticatedAtMs) && timestamp(facts.expiresAtMs) &&
      facts.authenticatedAtMs <= now && now < facts.expiresAtMs &&
      now - facts.authenticatedAtMs <= maxAuthAgeMs;
  }

  function copyFacts(facts) {
    return Object.freeze({
      environment:facts.environment, service:facts.service, issuer:facts.issuer,
      audience:facts.audience, subject:facts.subject, sessionId:facts.sessionId,
      sessionVersion:facts.sessionVersion, active:facts.active,
      authenticatedAtMs:facts.authenticatedAtMs, expiresAtMs:facts.expiresAtMs
    });
  }

  function sameSession(a,b) {
    return a.environment === b.environment && a.service === b.service &&
      a.issuer === b.issuer && a.audience === b.audience &&
      a.subject === b.subject && a.sessionId === b.sessionId &&
      a.sessionVersion === b.sessionVersion &&
      a.authenticatedAtMs === b.authenticatedAtMs &&
      a.expiresAtMs === b.expiresAtMs;
  }

  // Fixture handles must be opaque objects already known to the harness.
  // The handle is never kept in the issued context or returned to callers.
  function verifyFixture(handle, service, purpose) {
    try {
      if (!handle || typeof handle !== 'object' ||
          !services.includes(service) || !purposes.includes(purpose)) return null;
      const now = clock();
      const raw = resolve(handle,service,purpose);
      if (!raw) return null;
      const facts = copyFacts(raw);
      if (!validFacts(facts,service,now)) return null;
      const latestRaw = current(facts.sessionId,service);
      if (!latestRaw) return null;
      const latest = copyFacts(latestRaw);
      const checkedAt = clock();
      if (!timestamp(checkedAt) || checkedAt < now ||
          !validFacts(facts,service,checkedAt) || !validFacts(latest,service,checkedAt) ||
          !sameSession(facts,latest)) return null;
      const context = Object.freeze(Object.create(null));
      issued.set(context,Object.freeze({facts,purpose,issuedAtMs:checkedAt}));
      return context;
    } catch {
      // No logging or propagation of provider errors or identifiers.
      return null;
    }
  }

  // Recheck at use time; a serialized, copied or foreign object has no brand.
  // Result is INTERNAL identity evidence only, never a resource entitlement.
  function inspectCurrent(context, service, purpose) {
    try {
      const entry = issued.get(context);
      if (!entry || entry.facts.service !== service || entry.purpose !== purpose) return null;
      const latestRaw = current(entry.facts.sessionId,service);
      if (!latestRaw) return null;
      const latest = copyFacts(latestRaw);
      const now = clock();
      if (!timestamp(now) || now < entry.issuedAtMs ||
          now - entry.issuedAtMs > maxContextAgeMs ||
          !validFacts(entry.facts,service,now) || !validFacts(latest,service,now) ||
          !sameSession(entry.facts,latest)) return null;
      return Object.freeze({
        environment:latest.environment, service:latest.service, issuer:latest.issuer,
        subject:latest.subject, sessionId:latest.sessionId, sessionVersion:latest.sessionVersion,
        authenticatedAtMs:latest.authenticatedAtMs, expiresAtMs:latest.expiresAtMs, purpose
      });
    } catch { return null; }
  }

  function invalidate(context) { return issued.delete(context); }
  return Object.freeze({verifyFixture,inspectCurrent,invalidate});
}
module.exports = Object.freeze({createSyntheticTrustContext});
