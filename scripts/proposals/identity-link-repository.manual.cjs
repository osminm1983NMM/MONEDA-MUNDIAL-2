'use strict';

// Disposable synthetic repository draft. NOT durable storage, authentication,
// an endpoint, or a production adapter. Do not import into app/gateway.
// No network, SQL, account, ledger, credential or balance access.
// Fixture insertion and confirmation must never be exposed to a client.
const { randomUUID } = require('node:crypto');
const { planAssociation, planTransition } = require('./identity-link-policy.manual.cjs');
const fixture = v => typeof v === 'string' && /^fixture-[a-z0-9-]{1,64}$/.test(v);
const stamp = v => Number.isSafeInteger(v) && v >= 0;
const identityKey = v => JSON.stringify([v.environment, v.issuer, v.subject]);
const denied = () => Object.freeze({ ok: false, code: 'REQUEST_REJECTED' });
const unavailable = () => Object.freeze({ ok: false, code: 'UNAVAILABLE' });

function createSyntheticLinkRepository() {
  // Single-process, synchronous copy-on-write; not distributed concurrency.
  let state = { intents: new Map(), links: new Map(), roots: new Set(), audit: [] };

  function seedFixture(input) {
    // Only an already-proved, consented synthetic intent may be seeded.
    // This deliberately does NOT implement proof, consent, or session verification.
    let row;
    try { row = structuredClone(input); } catch { return denied(); }
    if (!row || !fixture(row.id) || !fixture(row.initiatorSession) ||
        !fixture(row.secondarySession) || row.initiatorSession === row.secondarySession ||
        !fixture(row.consentRef) || !stamp(row.expiresAt) || row.expiresAt === 0 ||
        !stamp(row.proofExpiresAt) || row.proofExpiresAt === 0 ||
        row.proofExpiresAt > row.expiresAt || state.intents.has(row.id) ||
        !planAssociation({a:row.a,b:row.b,rootA:null,rootB:null}).ok) return denied();
    // Copy only permitted fixture fields; never retain arbitrary input.
    const intent = {id:row.id, a:row.a, b:row.b,
      initiatorSession:row.initiatorSession, secondarySession:row.secondarySession,
      consentRef:row.consentRef, expiresAt:row.expiresAt,
      proofExpiresAt:row.proofExpiresAt, version:1, status:'AWAITING_CONSENT'};
    const intents = new Map(state.intents);
    intents.set(row.id, intent);
    state = {...state, intents};
    return Object.freeze({ok:true, version:1});
  }

  function confirmFixture(input) {
    // Session flags are simulation inputs, NOT actual verification.
    let req;
    try { req = structuredClone(input); } catch { return denied(); }
    if (!req || !fixture(req.id) || !fixture(req.operation) ||
        !fixture(req.initiatorSession) || !fixture(req.secondarySession) ||
        !fixture(req.consentRef) || !stamp(req.now) ||
        !Number.isSafeInteger(req.version) || req.version < 1 ||
        req.initiatorActive !== true || req.secondaryActive !== true) return denied();
    const row = state.intents.get(req.id);
    if (!row || row.initiatorSession !== req.initiatorSession ||
        row.secondarySession !== req.secondarySession || row.consentRef !== req.consentRef ||
        req.now >= row.expiresAt || req.now >= row.proofExpiresAt) return denied();
    if (row.status === 'LINKED') {
      return row.operation === req.operation && row.confirmedVersion === req.version
        ? Object.freeze({ok:true, code:'OK'}) : denied();
    }
    if (row.version !== req.version) return denied();
    const transition = planTransition({state:row.status,event:'CONFIRM_TRANSACTION_PLAN',
      now:req.now,expiresAt:row.expiresAt});
    if (!transition.ok) return denied();

    try {
      const a = identityKey(row.a), b = identityKey(row.b);
      const rootA = state.links.get(a) ?? null, rootB = state.links.get(b) ?? null;
      const plan = planAssociation({a:row.a,b:row.b,rootA,rootB});
      if (!plan.ok) return denied();
      const links = new Map(state.links), roots = new Set(state.roots);
      const intents = new Map(state.intents);
      let root = plan.root;
      if (plan.action === 'CREATE_ROOT_AND_BOTH') {
        root = randomUUID();
        if (roots.has(root)) return unavailable();
        roots.add(root);
      } else if (!roots.has(root)) return unavailable();

      // Never overwrite an incompatible association.
      if ((links.has(a) && links.get(a) !== root) ||
          (links.has(b) && links.get(b) !== root)) return denied();
      links.set(a, root); links.set(b, root);
      intents.set(row.id, {...row, status:transition.next, version:row.version+1,
        operation:req.operation, confirmedVersion:req.version});
      const audit = [...state.audit, Object.freeze({event:'LINK_CONFIRMED',
        operationId:randomUUID(), at:req.now})];
      const next = {intents,links,roots,audit};
      // Explicit fixture-only fault injection before commit; no partial state.
      if (req.simulateFailureBeforeCommit === true) return unavailable();
      state = next;
      return Object.freeze({ok:true,code:'OK'});
    } catch { return unavailable(); }
  }

  // Aggregate synthetic diagnostics only; no identities, roots or sessions.
  function counts() {
    return Object.freeze({intents:state.intents.size, associations:state.links.size,
      roots:state.roots.size, auditEvents:state.audit.length});
  }
  // Trusted internal fixture lookup only; never expose through a client API.
  // Version 1 is accurate only for this append-only prototype. Revocation,
  // durable versioning and a shared transactional read boundary are pending.
  function lookupFixtureAssociation(identity) {
    if (!identity || !['demo-synthetic','lab-synthetic'].includes(identity.environment)) return null;
    const other = identity.environment === 'demo-synthetic' ? 'lab-synthetic' : 'demo-synthetic';
    const validation = planAssociation({a:identity,
      b:{environment:other,issuer:'urn:mwd:fixture:'+other,subject:'fixture-validation'},
      rootA:null,rootB:null});
    if (!validation.ok) return null;
    const rootId = state.links.get(identityKey(identity));
    if (!rootId || !state.roots.has(rootId)) return null;
    return Object.freeze({
      association:Object.freeze({identity:Object.freeze({...identity}),rootId,active:true,version:1}),
      root:Object.freeze({id:rootId,active:true,version:1})
    });
  }
  return Object.freeze({seedFixture,confirmFixture,counts,lookupFixtureAssociation});
}

module.exports = Object.freeze({createSyntheticLinkRepository});
