'use strict';
// Synthetic-only authorization decision. No resource data, real credentials,
// network, enrollment mutation or monetary operation. Not a public endpoint.
// A true decision is not a reusable capability; future real reads must
// enforce authorization atomically with the resource operation.
const fixture = v => typeof v === 'string' && /^fixture:[A-Za-z0-9_-]{1,80}$/.test(v);
const time = v => Number.isSafeInteger(v) && v >= 0;
const positive = v => Number.isSafeInteger(v) && v > 0;
const service = v => v === 'demo' || v === 'lab';
const kinds = Object.freeze(['wallet','digital_coin','remittance']);
const deny = Object.freeze({allowed:false,code:'DENIED'});
const allow = Object.freeze({allowed:true,code:'SYNTHETIC_READ_ONLY'});
const key = a => JSON.stringify([a.environment,a.service,a.issuer,a.subject]);
const sessionKey = a => JSON.stringify([key(a),a.sessionId,a.sessionVersion,a.authenticatedAtMs,a.expiresAtMs]);

function createSyntheticResourceAuthorizer({trust,repository,enrollmentAuthority,clock} = {}) {
  if (typeof trust?.inspectCurrent !== 'function' ||
      typeof repository?.transact !== 'function' ||
      typeof enrollmentAuthority?.currentEnrollment !== 'function' ||
      typeof clock !== 'function') throw Error('INVALID_SYNTHETIC_CONFIGURATION');
  const read = enrollmentAuthority.currentEnrollment.bind(enrollmentAuthority);

  function authorize({context,source,operation,kind,resourceId} = {}) {
    try {
      if (!service(source) || operation !== 'read' ||
          !kinds.includes(kind) || !fixture(resourceId)) return deny;
      const actor = trust.inspectCurrent(context,source,'read_resource');
      if (!actor || actor.environment !== 'synthetic') return deny;
      return repository.transact(tx => {
        const own = tx.getAssociation(actor);
        if (!own || !positive(own.version)) return deny;
        // Only trusted fixture infrastructure supplies the explicit resource
        // grant and peer identity. Never accept these fields from a request.
        const raw = read(Object.freeze({actor:key(actor),service:source,kind,resourceId}));
        if (!raw || raw.active !== true || raw.environment !== 'synthetic' ||
            raw.actor !== key(actor) || raw.service !== source || raw.kind !== kind ||
            raw.resourceId !== resourceId || raw.operation !== 'read' ||
            raw.root !== own.root || raw.actorAssociationVersion !== own.version ||
            !positive(raw.peerAssociationVersion) || !time(raw.expiresAtMs)) return deny;
        const peer = raw.peer;
        if (!peer || peer.environment !== 'synthetic' || !service(peer.service) ||
            peer.service === source || !fixture(peer.issuer) || !fixture(peer.subject)) return deny;
        const peerLink = tx.getAssociation(peer);
        if (!peerLink || peerLink.root !== own.root ||
            peerLink.version !== raw.peerAssociationVersion) return deny;
        const grantExpiresAtMs = raw.expiresAtMs;
        const latest = trust.inspectCurrent(context,source,'read_resource');
        const t = clock();
        if (!latest || sessionKey(latest) !== sessionKey(actor) ||
            !time(t) || t >= latest.expiresAtMs || t >= grantExpiresAtMs) return deny;
        return allow;
      });
    } catch { return deny; }
  }
  return Object.freeze({authorize});
}
module.exports = Object.freeze({createSyntheticResourceAuthorizer});
