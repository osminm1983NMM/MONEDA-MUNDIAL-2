'use strict';
// Disposable, synchronous, in-memory repository for synthetic fixtures ONLY.
// Not durable, not a database adapter, and not an authentication boundary.
// Only a trusted future coordinator may use this internal API. Never expose
// transaction methods directly to the app, gateway, or untrusted requests.
const {STATES, EVENTS, proposeTransition, proposeAssociation} = require('./identity-link-domain.draft.cjs');
const fixture = v => typeof v === 'string' && /^fixture:[A-Za-z0-9_-]{1,80}$/.test(v);
const uuid = v => typeof v === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v) &&
  v !== '00000000-0000-0000-0000-000000000000';
const digest = v => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);
const time = v => Number.isSafeInteger(v) && v >= 0;
const fail = code => { throw Error(code); };
const immutable = o => Object.freeze(o);
const service = v => v === 'demo' || v === 'lab';
function identityKey(facts) {
  if (facts?.environment !== 'synthetic' || !service(facts.service) ||
      !fixture(facts.issuer) || !fixture(facts.subject)) fail('INVALID_SYNTHETIC_IDENTITY');
  return JSON.stringify(['synthetic',facts.service,facts.issuer,facts.subject]);
}
function createSyntheticLinkRepository() {
  let store = {roots:new Set(), associations:new Map(), intents:new Map(),
    outcomes:new Map(), audit:new Map(), associationVersions:new Map()};
  let busy = false;

  // All maps contain immutable records or primitives. Copy-on-write permits
  // full rollback on a thrown error. No async work, real I/O or nested commits.
  function transact(work) {
    if (busy || typeof work !== 'function') fail('INVALID_TRANSACTION');
    busy = true;
    let open = true;
    const draft = {roots:new Set(store.roots), associations:new Map(store.associations),
      intents:new Map(store.intents), outcomes:new Map(store.outcomes), audit:new Map(store.audit),
      associationVersions:new Map(store.associationVersions)};
    const guard = () => { if (!open) fail('TRANSACTION_CLOSED'); };
    const requireIntent = id => {
      if (!uuid(id)) fail('INVALID_INTENT');
      const row = draft.intents.get(id);
      if (!row) fail('INTENT_NOT_FOUND');
      return row;
    };
    const advance = (row,event,nowMs,expectedVersion,patch={}) => {
      if (row.version !== expectedVersion || row.version >= Number.MAX_SAFE_INTEGER) fail('VERSION_CONFLICT');
      if (!time(nowMs) || nowMs < row.updatedAtMs) fail('INVALID_CLOCK');
      const transition = proposeTransition({state:row.state,event,nowMs,expiresAtMs:row.expiresAtMs});
      if (!transition.ok && transition.code !== 'EXPIRED') fail('INVALID_TRANSITION');
      const next = immutable({...row,...patch,state:transition.nextState,
        version:row.version+1,updatedAtMs:nowMs});
      draft.intents.set(row.id,next);
      return next;
    };
    const outcomeKey = (actor,id,key) => JSON.stringify([actor,id,key]);

    const bumpAssociation = key => {
      const old = draft.associationVersions.get(key) ?? 0;
      if (old >= Number.MAX_SAFE_INTEGER) fail('VERSION_CONFLICT');
      draft.associationVersions.set(key,old+1);
    };
    const tx = immutable({
      begin({id,initiator,targetService,sessionId,sessionVersion,nowMs,expiresAtMs,challengeDigest} = {}) {
        guard();
        const actor = identityKey(initiator);
        if (!uuid(id) || draft.intents.has(id) || !service(targetService) ||
            initiator.service === targetService || !fixture(sessionId) || !time(sessionVersion) ||
            !time(nowMs) || !time(expiresAtMs) || nowMs >= expiresAtMs ||
            !digest(challengeDigest)) fail('INVALID_INTENT');
        const row = immutable({id,actor,targetService,sessionId,sessionVersion,
          expiresAtMs,challengeDigest,proofDigest:null,secondary:null,
          state:STATES.PENDING_PROOF,version:0,updatedAtMs:nowMs});
        draft.intents.set(id,row);
        return row;
      },
      getIntent(id) { guard(); return requireIntent(id); },
      // Coordinator must verify challenge, callback, proof freshness, ownership
      // and session binding first. Digests here are references, not proof.
      recordProof({id,expectedVersion,secondary,proofDigest,nowMs} = {}) {
        guard();
        const row = requireIntent(id);
        const second = identityKey(secondary);
        if (secondary.service !== row.targetService || second === row.actor ||
            !digest(proofDigest)) fail('INVALID_PROOF_FACTS');
        if (time(nowMs) && nowMs >= row.expiresAtMs) {
          return advance(row,EVENTS.EXPIRE,nowMs,expectedVersion);
        }
        return advance(row,EVENTS.RECORD_PROOF,nowMs,expectedVersion,
          {secondary:second,proofDigest,challengeDigest:null});
      },
      // Internal operation: caller has reverified both sessions and explicit
      // consent to the exact pair. No automatic authorization or enrollment.
      // Supply an opaque root ID even if no new root will be needed.
      confirm({id,initiator,secondary,sessionId,sessionVersion,expectedVersion,
        proofDigest,consentDigest,operationKey,newRootId,nowMs,eventId} = {}) {
        guard();
        const row = requireIntent(id);
        const actor = identityKey(initiator), second = identityKey(secondary);
        if (actor !== row.actor || second !== row.secondary ||
            sessionId !== row.sessionId || sessionVersion !== row.sessionVersion ||
            !digest(proofDigest) || proofDigest !== row.proofDigest ||
            !digest(consentDigest) || !fixture(operationKey) ||
            !uuid(newRootId) || !uuid(eventId) || !time(nowMs) ||
            nowMs < row.updatedAtMs) fail('INVALID_CONFIRMATION_FACTS');
        const key = outcomeKey(actor,id,operationKey);
        const prior = draft.outcomes.get(key);
        const fingerprint = JSON.stringify([second,sessionId,sessionVersion,proofDigest,consentDigest,expectedVersion]);
        if (prior) {
          if (prior.fingerprint !== fingerprint) fail('IDEMPOTENCY_CONFLICT');
          return prior.result;
        }
        if (row.state !== STATES.AWAITING_CONSENT) fail('INVALID_TRANSITION');
        if (nowMs >= row.expiresAtMs) {
          advance(row,EVENTS.EXPIRE,nowMs,expectedVersion);
          return immutable({code:'EXPIRED'});
        }
        if (draft.audit.has(eventId)) fail('AUDIT_CONFLICT');
        const a = draft.associations.get(actor) ?? null;
        const b = draft.associations.get(second) ?? null;
        const decision = proposeAssociation({rootA:a,rootB:b});
        if (decision.action === 'DENY_INVALID_FACTS') fail('INVALID_ASSOCIATION');
        const conflict = decision.action === 'DENY_DISTINCT_ROOTS';
        if (!conflict) {
          let root = decision.existingRoot;
          if (decision.action === 'CREATE_ROOT_AND_BOTH') {
            if (draft.roots.has(newRootId)) fail('ROOT_CONFLICT');
            root = newRootId;
            draft.roots.add(root);
          }
          if (!draft.roots.has(root)) fail('ROOT_NOT_FOUND');
          if (a !== null && a !== root || b !== null && b !== root) fail('ASSOCIATION_CONFLICT');
          if (a === null) bumpAssociation(actor);
          if (b === null) bumpAssociation(second);
          draft.associations.set(actor,root);
          draft.associations.set(second,root);
        }
        advance(row,conflict?EVENTS.REJECT:EVENTS.CONFIRM,nowMs,expectedVersion);
        const result = immutable({code:conflict?'CONFLICT':'LINKED'});
        draft.outcomes.set(key,immutable({fingerprint,result}));
        draft.audit.set(eventId,immutable({eventId,kind:'LINK_CONFIRMATION',code:result.code,atMs:nowMs}));
        return result;
      },
      // Internal synthetic-only projection: a root is not an entitlement.
      getAssociation(identity) {
        guard();
        const key = identityKey(identity);
        const root = draft.associations.get(key);
        if (!root || !draft.roots.has(root)) return null;
        return immutable({root,version:draft.associationVersions.get(key)});
      },
      // Proposed fixture policy only: detach the verified actor, never delete
      // another identity or a root. The trusted coordinator must independently
      // authorize recovery/consent. Conservatively invalidate ALL open fixture
      // intents on revocation, including those whose target is not yet known.
      revokeOwn({identity,expectedAssociationVersion,eventId,nowMs} = {}) {
        guard();
        const key = identityKey(identity);
        const version = draft.associationVersions.get(key);
        if (!draft.associations.has(key) || version !== expectedAssociationVersion ||
            !uuid(eventId) || draft.audit.has(eventId) || !time(nowMs)) fail('INVALID_REVOCATION');
        for (const row of draft.intents.values()) {
          if (row.state !== STATES.PENDING_PROOF && row.state !== STATES.AWAITING_CONSENT) continue;
          advance(row,EVENTS.CANCEL,nowMs,row.version,{challengeDigest:null,proofDigest:null});
        }
        draft.associations.delete(key);
        bumpAssociation(key);
        draft.audit.set(eventId,immutable({eventId,kind:'LINK_REVOCATION',code:'REVOKED',atMs:nowMs}));
        return immutable({code:'REVOKED'});
      },
      cancel({id,initiator,sessionId,sessionVersion,expectedVersion,nowMs} = {}) {
        guard();
        const row = requireIntent(id);
        if (identityKey(initiator) !== row.actor || sessionId !== row.sessionId ||
            sessionVersion !== row.sessionVersion) fail('INVALID_CANCEL_FACTS');
        const next = advance(row,EVENTS.CANCEL,nowMs,expectedVersion,{challengeDigest:null,proofDigest:null});
        return immutable({code:next.state});
      }
    });

    try {
      const result = work(tx);
      if (result && typeof result.then === 'function') fail('ASYNC_TRANSACTION_FORBIDDEN');
      store = draft;
      return result;
    } finally {
      open = false;
      busy = false;
    }
  }

  // Counts only; no account, financial record, session credential or identifier
  // is exposed. Process restart loses all state, by design.
  function counts() {
    return immutable({roots:store.roots.size,associations:store.associations.size,
      intents:store.intents.size,outcomes:store.outcomes.size,audit:store.audit.size});
  }
  return immutable({transact,counts});
}
module.exports = immutable({createSyntheticLinkRepository});
