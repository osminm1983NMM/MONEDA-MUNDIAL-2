'use strict';
// Synthetic-only authorization decision. No resource data, real credentials,
// network, enrollment mutation or monetary operation. Not a public endpoint.
// A true decision is not a reusable capability; future real reads must
// enforce authorization atomically with the resource operation.
const fixture = v => typeof v === 'string' && /^fixture:[A-Za-z0-9_-]{1,80}$/.test(v);
const time = v => Number.isSafeInteger(v) && v >= 0;
const positive = v => Number.isSafeInteger(v) && v > 0;
const service = v => v === 'demo' || v === 'lab';
const kinds = Object.freeze(['wallet','digital_coin','remittance','conversion']);
const deny = Object.freeze({allowed:false,code:'DENIED'});
const allow = Object.freeze({allowed:true,code:'SYNTHETIC_READ_ONLY'});
const key = a => JSON.stringify([a.environment,a.service,a.issuer,a.subject]);
const sessionKey = a => JSON.stringify([key(a),a.sessionId,a.sessionVersion,a.authenticatedAtMs,a.expiresAtMs]);

function createSyntheticResourceAuthorizer({trust,repository,enrollmentAuthority,resourceAuthority,clock} = {}) {
  if (typeof trust?.inspectCurrent !== 'function' ||
      typeof repository?.transact !== 'function' ||
      typeof enrollmentAuthority?.currentEnrollment !== 'function' ||
      typeof resourceAuthority?.currentResource !== 'function' ||
      typeof clock !== 'function') throw Error('INVALID_SYNTHETIC_CONFIGURATION');
  const read = enrollmentAuthority.currentEnrollment.bind(enrollmentAuthority);
  const resource = resourceAuthority.currentResource.bind(resourceAuthority);

  function inspectReadBinding({context,source,operation,kind,resourceId} = {}) {
    try {
      if (source !== 'lab' || operation !== 'read' ||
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
            !positive(raw.peerAssociationVersion) || !positive(raw.resourceVersion) ||
            !positive(raw.version) || !time(raw.expiresAtMs)) return deny;
        const peer = raw.peer;
        if (!peer || peer.environment !== 'synthetic' || !service(peer.service) ||
            peer.service === source || !fixture(peer.issuer) || !fixture(peer.subject)) return deny;
        const peerLink = tx.getAssociation(peer);
        if (!peerLink || peerLink.root !== own.root ||
            peerLink.version !== raw.peerAssociationVersion) return deny;
        // A grant does not prove resource ownership. Independently resolve
        // its current owner/version from trusted synthetic resource metadata.
        // Neither port may derive facts from client-provided claims.
        const grantExpiresAtMs = raw.expiresAtMs;
        const resourceVersion = raw.resourceVersion;
        const grantVersion = raw.version;
        const peerKey = key(peer);
        const resourceScope = Object.freeze({environment:'synthetic',service:source,kind,resourceId});
        const owned = record => record?.active === true &&
          record.environment === 'synthetic' && record.service === source &&
          record.kind === kind && record.resourceId === resourceId &&
          record.ownerRoot === own.root && record.version === resourceVersion;
        if (!owned(resource(resourceScope))) return deny;
        const latest = trust.inspectCurrent(context,source,'read_resource');
        // Re-read grant and owner after session inspection. This is a
        // synthetic synchronous guard, not a distributed atomic guarantee.
        const fresh = read(Object.freeze({actor:key(actor),service:source,kind,resourceId}));
        if (!fresh || fresh.active !== true || fresh.environment !== 'synthetic' ||
            fresh.actor !== key(actor) || fresh.service !== source || fresh.kind !== kind ||
            fresh.resourceId !== resourceId || fresh.operation !== 'read' ||
            fresh.root !== own.root || fresh.actorAssociationVersion !== own.version ||
            fresh.peerAssociationVersion !== peerLink.version || !fresh.peer || key(fresh.peer) !== peerKey ||
            fresh.version !== grantVersion || fresh.resourceVersion !== resourceVersion ||
            fresh.expiresAtMs !== grantExpiresAtMs || !owned(resource(resourceScope))) return deny;
        const t = clock();
        if (!latest || sessionKey(latest) !== sessionKey(actor) ||
            !time(t) || t >= latest.expiresAtMs || t >= grantExpiresAtMs) return deny;
        // Internal binding, never sent to the app or logged. A second
        // successful decision alone cannot establish the same resource version.
        return Object.freeze({...allow,binding:Object.freeze({
          actor:key(actor),session:sessionKey(actor),root:own.root,
          actorAssociationVersion:own.version,peer:peerKey,
          peerAssociationVersion:peerLink.version,grantVersion,resourceVersion,
          grantExpiresAtMs,source,kind,resourceId
        })});
      });
    } catch { return deny; }
  }
  // Preserve the narrow decision API for synthetic callers that do not read
  // data. Only the trusted read bridge may consume inspectReadBinding.
  function authorize(scope) {
    return inspectReadBinding(scope).allowed === true ? allow : deny;
  }
  return Object.freeze({authorize,inspectReadBinding});
}
module.exports = Object.freeze({createSyntheticResourceAuthorizer});
