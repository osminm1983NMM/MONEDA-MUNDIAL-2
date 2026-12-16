'use strict';
// Isolated domain draft. Not imported by the app, gateway or any workflow.
// No provider, authentication, persistence, network, financial access or I/O.
// Inputs are hypothetical already-verified internal facts, NOT client claims.
// This module only proposes decisions; callers must never treat a decision
// as a committed association, proof of consent, or authorization to read.
const STATES = Object.freeze({
  PENDING_PROOF: 'PENDING_PROOF',
  AWAITING_CONSENT: 'AWAITING_CONSENT',
  LINKED: 'LINKED',
  CANCELLED: 'CANCELLED',
  EXPIRED: 'EXPIRED',
  REJECTED: 'REJECTED'
});
const EVENTS = Object.freeze({
  RECORD_PROOF: 'RECORD_PROOF',
  CONFIRM: 'CONFIRM',
  CANCEL: 'CANCEL',
  EXPIRE: 'EXPIRE',
  REJECT: 'REJECT'
});
const terminal = new Set([STATES.LINKED, STATES.CANCELLED, STATES.EXPIRED, STATES.REJECTED]);
const states = new Set(Object.values(STATES));
const events = new Set(Object.values(EVENTS));
const safeTime = n => Number.isSafeInteger(n) && n >= 0;
const result = (ok, code, nextState) => Object.freeze({ok, code, nextState});

// No default time or production TTL. Caller supplies authoritative time.
// Only calculate a proposed transition after trust checks elsewhere.
// CONFIRM does NOT prove that the transaction or audit event committed.
function proposeTransition({state, event, nowMs, expiresAtMs} = {}) {
  if (!states.has(state) || !events.has(event) ||
      !safeTime(nowMs) || !safeTime(expiresAtMs)) {
    return result(false, 'REQUEST_REJECTED', null);
  }
  if (terminal.has(state)) {
    return result(false, 'TERMINAL', state);
  }
  if (nowMs >= expiresAtMs) {
    return result(false, 'EXPIRED', STATES.EXPIRED);
  }
  if (event === EVENTS.EXPIRE) return result(false, 'REQUEST_REJECTED', state);
  if (event === EVENTS.CANCEL) return result(true, 'CANCEL_PROPOSED', STATES.CANCELLED);
  if (event === EVENTS.REJECT) return result(true, 'REJECTION_PROPOSED', STATES.REJECTED);
  if (state === STATES.PENDING_PROOF && event === EVENTS.RECORD_PROOF) {
    return result(true, 'PROOF_TRANSITION_PROPOSED', STATES.AWAITING_CONSENT);
  }
  if (state === STATES.AWAITING_CONSENT && event === EVENTS.CONFIRM) {
    return result(true, 'LINK_TRANSITION_PROPOSED', STATES.LINKED);
  }
  return result(false, 'REQUEST_REJECTED', state);
}

// A null root is an explicitly confirmed absence, never a lookup error.
// Root IDs are opaque synthetic UUID-shaped values; no root is created here.
// Distinct verified identities, active association status, allowed environment,
// transaction isolation and uniqueness are enforced by future trusted components.
const rootId = x => typeof x === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x) &&
  x !== '00000000-0000-0000-0000-000000000000';
const association = (action, existingRoot = null) => Object.freeze({action, existingRoot});
function proposeAssociation({rootA, rootB} = {}) {
  if (!(rootA === null || rootId(rootA)) || !(rootB === null || rootId(rootB))) {
    return association('DENY_INVALID_FACTS');
  }
  if (rootA === null && rootB === null) return association('CREATE_ROOT_AND_BOTH');
  if (rootA === null) return association('ADD_A_TO_B_ROOT', rootB);
  if (rootB === null) return association('ADD_B_TO_A_ROOT', rootA);
  if (rootA === rootB) return association('ALREADY_LINKED', rootA);
  return association('DENY_DISTINCT_ROOTS');
}

module.exports = Object.freeze({STATES, EVENTS, proposeTransition, proposeAssociation});
