'use strict';
// Synthetic integration draft, NOT an authentication provider or public route.
// All authorities are injected trusted fixture infrastructure. No live tokens,
// network, SDK, hosted database, account balances or service enrollment.
const {randomUUID, randomBytes, createHash, timingSafeEqual} = require('node:crypto');
const {STATES} = require('./identity-link-domain.draft.cjs');
const positive = v => Number.isSafeInteger(v) && v > 0;
const time = v => Number.isSafeInteger(v) && v >= 0;
const fixture = v => typeof v === 'string' && /^fixture:[A-Za-z0-9_-]{1,80}$/.test(v);
const hex = v => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);
const service = v => v === 'demo' || v === 'lab';
const hash = v => createHash('sha256').update(v,'utf8').digest('hex');
const match = (a,b) => hex(a) && hex(b) && timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'));
const response = code => Object.freeze({code});
const requireFact = ok => { if (!ok) throw Error('REQUEST_REJECTED'); };
const actorKey = a => JSON.stringify([a.environment,a.service,a.issuer,a.subject]);
const sessionKey = a => JSON.stringify([actorKey(a),a.sessionId,a.sessionVersion,a.authenticatedAtMs,a.expiresAtMs]);
const opaque = v => !!v && typeof v === 'object';

function createSyntheticLinkCoordinator({trust, repository, evidenceAuthority, clock, policy} = {}) {
  if (typeof trust?.inspectCurrent !== 'function' || typeof repository?.transact !== 'function' ||
      typeof evidenceAuthority?.resolveProof !== 'function' || typeof evidenceAuthority?.resolveConsent !== 'function' ||
      typeof clock !== 'function' || !positive(policy?.intentTtlMs) ||
      !positive(policy?.proofMaxAgeMs) || !positive(policy?.consentMaxAgeMs)) {
    throw Error('INVALID_SYNTHETIC_CONFIGURATION');
  }
  const ttl = policy.intentTtlMs, proofAge = policy.proofMaxAgeMs, consentAge = policy.consentMaxAgeMs;
  const resolveProof = evidenceAuthority.resolveProof.bind(evidenceAuthority);
  const resolveConsent = evidenceAuthority.resolveConsent.bind(evidenceAuthority);
  const resolveRevocation = typeof evidenceAuthority.resolveRevocation === 'function'
    ? evidenceAuthority.resolveRevocation.bind(evidenceAuthority) : null;
  function now() { const v = clock(); requireFact(time(v)); return v; }
  function current(ctx, svc, purpose) {
    requireFact(service(svc));
    const a = trust.inspectCurrent(ctx,svc,purpose);
    if (!a || a.environment !== 'synthetic') throw Error('AUTH_REQUIRED');
    return a;
  }
  function owner(row,a) {
    requireFact(row.actor === actorKey(a) && row.sessionId === a.sessionId && row.sessionVersion === a.sessionVersion);
  }
  function fresh(at,t,limit) { return time(at) && at <= t && t-at <= limit; }
  // Resolve opaque proof handles only through the fixture authority. Do not
  // trust proof or consent objects supplied by an untrusted caller.
  function proof(handle,row,a,b,t) {
    requireFact(opaque(handle));
    const raw = resolveProof(handle);
    requireFact(raw && typeof raw === 'object');
    const p = {id:raw.id,intentId:raw.intentId,initiator:raw.initiator,
      secondary:raw.secondary,targetService:raw.targetService,
      challengeDigest:raw.challengeDigest,issuedAtMs:raw.issuedAtMs};
    requireFact(fixture(p.id) && p.intentId === row.id &&
      p.initiator === sessionKey(a) && p.secondary === sessionKey(b) &&
      p.targetService === row.targetService && hex(p.challengeDigest) &&
      fresh(p.issuedAtMs,t,proofAge));
    return Object.freeze({digest:hash(JSON.stringify([p.id,p.intentId,p.initiator,p.secondary,
      p.targetService,p.challengeDigest,p.issuedAtMs])),challengeDigest:p.challengeDigest,issuedAtMs:p.issuedAtMs});
  }
  function consent(handle,row,a,b,p,t) {
    requireFact(opaque(handle));
    const raw = resolveConsent(handle);
    requireFact(raw && typeof raw === 'object');
    const c = {id:raw.id,intentId:raw.intentId,initiator:raw.initiator,
      secondary:raw.secondary,targetService:raw.targetService,
      proofDigest:raw.proofDigest,accepted:raw.accepted,issuedAtMs:raw.issuedAtMs};
    requireFact(fixture(c.id) && c.intentId === row.id && c.initiator === sessionKey(a) &&
      c.secondary === sessionKey(b) && c.targetService === row.targetService &&
      c.accepted === true && match(c.proofDigest,p.digest) &&
      fresh(c.issuedAtMs,t,consentAge) && c.issuedAtMs >= p.issuedAtMs);
    return hash(JSON.stringify([c.id,c.intentId,c.initiator,c.secondary,
      c.targetService,c.proofDigest,c.accepted,c.issuedAtMs]));
  }
  function recheck(ctx,a,purpose,t) {
    const latest = current(ctx,a.service,purpose);
    requireFact(sessionKey(latest) === sessionKey(a) && t < latest.expiresAtMs);
    return latest;
  }
  function guarded(work) {
    try { return work(); }
    catch (err) {
      // No identifiers, tokens, roots, or internal conflict details in output.
      return response(err?.message === 'AUTH_REQUIRED'?'AUTH_REQUIRED':'REQUEST_REJECTED');
    }
  }

  return Object.freeze({
    begin({context,source,target} = {}) {
      return guarded(() => {
        const a = current(context,source,'begin_link');
        requireFact(service(target) && target !== source);
        const t = now(), id = randomUUID(), challenge = randomBytes(32).toString('hex');
        const expiresAtMs = Math.min(t+ttl,a.expiresAtMs);
        requireFact(time(expiresAtMs) && expiresAtMs > t);
        return repository.transact(tx => {
          recheck(context,a,'begin_link',t);
          tx.begin({id,initiator:a,targetService:target,sessionId:a.sessionId,
            sessionVersion:a.sessionVersion,nowMs:t,expiresAtMs,challengeDigest:hash(challenge)});
          // Synthetic handoff only. Challenge is not persisted in plaintext.
          return Object.freeze({code:'PENDING_PROOF',intentId:id,challenge,expiresAtMs,version:0});
        });
      });
    },
    attach({context,secondaryContext,source,target,intentId,expectedVersion,proofHandle} = {}) {
      return guarded(() => {
        const a = current(context,source,'attach_proof');
        const b = current(secondaryContext,target,'attach_proof');
        return repository.transact(tx => {
          const row = tx.getIntent(intentId);
          owner(row,a);
          requireFact(row.targetService === target && row.state === STATES.PENDING_PROOF);
          const t = now(), p = proof(proofHandle,row,a,b,t);
          requireFact(match(p.challengeDigest,row.challengeDigest) && p.issuedAtMs >= row.updatedAtMs);
          recheck(context,a,'attach_proof',t);
          recheck(secondaryContext,b,'attach_proof',t);
          const committedAt = now();
          requireFact(committedAt >= t && committedAt < a.expiresAtMs &&
            committedAt < b.expiresAtMs && fresh(p.issuedAtMs,committedAt,proofAge));
          const next = tx.recordProof({id:intentId,expectedVersion,secondary:b,proofDigest:p.digest,nowMs:committedAt});
          return Object.freeze({code:next.state,version:next.version});
        });
      });
    },
    confirm({context,secondaryContext,source,target,intentId,expectedVersion,proofHandle,consentHandle,operationKey} = {}) {
      return guarded(() => {
        const a = current(context,source,'confirm_link');
        const b = current(secondaryContext,target,'confirm_link');
        requireFact(fixture(operationKey));
        return repository.transact(tx => {
          const row = tx.getIntent(intentId);
          owner(row,a);
          requireFact(row.targetService === target && row.secondary === actorKey(b));
          const t = now(), p = proof(proofHandle,row,a,b,t);
          requireFact(match(p.digest,row.proofDigest));
          const c = consent(consentHandle,row,a,b,p,t);
          recheck(context,a,'confirm_link',t);
          recheck(secondaryContext,b,'confirm_link',t);
          const committedAt = now();
          requireFact(committedAt >= t && committedAt < a.expiresAtMs && committedAt < b.expiresAtMs);
          requireFact(fresh(p.issuedAtMs,committedAt,proofAge) &&
            match(c,consent(consentHandle,row,a,b,p,committedAt)));
          // Repository commits association, terminal state, outcome and audit
          // together. A replay returns a historical outcome, never permission.
          const r = tx.confirm({id:intentId,initiator:a,secondary:b,sessionId:a.sessionId,
            sessionVersion:a.sessionVersion,expectedVersion,proofDigest:p.digest,consentDigest:c,
            operationKey,newRootId:randomUUID(),eventId:randomUUID(),nowMs:committedAt});
          return response(r.code);
        });
      });
    },
    status({context,source,intentId} = {}) {
      return guarded(() => {
        const a = current(context,source,'read_link');
        return repository.transact(tx => {
          const row = tx.getIntent(intentId);
          owner(row,a);
          const t = now();
          recheck(context,a,'read_link',t);
          const pending = row.state === STATES.PENDING_PROOF || row.state === STATES.AWAITING_CONSENT;
          return Object.freeze({code:pending && t >= row.expiresAtMs ? 'EXPIRED' : row.state,version:row.version});
        });
      });
    },
    cancel({context,source,intentId,expectedVersion} = {}) {
      return guarded(() => {
        const a = current(context,source,'cancel_link');
        return repository.transact(tx => {
          const row = tx.getIntent(intentId);
          owner(row,a);
          const t = now();
          recheck(context,a,'cancel_link',t);
          return tx.cancel({id:intentId,initiator:a,sessionId:a.sessionId,
            sessionVersion:a.sessionVersion,expectedVersion,nowMs:t});
        });
      });
    }
    // No revocation is allowed without an independently authorized fixture
    // handle bound to the current actor, session and exact association version.
    revoke({context,source,revocationHandle} = {}) {
      return guarded(() => {
        const a = current(context,source,'revoke_link');
        requireFact(resolveRevocation && opaque(revocationHandle));
        return repository.transact(tx => {
          const linked = tx.getAssociation(a);
          requireFact(linked && positive(linked.version));
          const t = now(), r = resolveRevocation(revocationHandle);
          requireFact(r && r.accepted === true && r.recoveryApproved === true &&
            r.actor === sessionKey(a) && r.root === linked.root &&
            r.associationVersion === linked.version && fresh(r.issuedAtMs,t,consentAge));
          const issuedAtMs = r.issuedAtMs;
          recheck(context,a,'revoke_link',t);
          const committedAt = now();
          requireFact(committedAt >= t && committedAt < a.expiresAtMs &&
            fresh(issuedAtMs,committedAt,consentAge));
          return tx.revokeOwn({identity:a,expectedAssociationVersion:linked.version,
            eventId:randomUUID(),nowMs:committedAt});
        });
      });
    }
    // No resource access or enrollment API is exported by this coordinator.
  });
}
module.exports = Object.freeze({createSyntheticLinkCoordinator});
