'use strict';

// Isolated, provider-neutral draft of the identity-link decision policy.
// NOT an authentication adapter, endpoint, repository, or authorization grant.
// Never import into the installed app or gateway before separate review.
// Inputs must come from trusted, freshly verified server state and locked
// repository records, never from a client request. No I/O or money operations.

const STATES = Object.freeze([
  'PENDING_PROOF', 'AWAITING_CONSENT', 'LINKED',
  'CANCELLED', 'EXPIRED', 'REJECTED'
]);
const TERMINAL = new Set(['LINKED', 'CANCELLED', 'EXPIRED', 'REJECTED']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const validRoot = value => typeof value === 'string' && UUID.test(value);
const reject = () => Object.freeze({ok: false, code: 'REQUEST_REJECTED'});

function exactRecord(value, keys) {
  if (!value || typeof value !== 'object' ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(value))) return false;
  const actual = Reflect.ownKeys(value);
  return actual.length === keys.length && keys.every(key => {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    return descriptor && Object.hasOwn(descriptor, 'value');
  });
}

// Only synthetic environment identifiers are accepted by this draft.
// No actual issuer, token or external subject is handled here.
function validIdentity(value) {
  return exactRecord(value, ['environment', 'issuer', 'subject']) &&
    ['demo-synthetic', 'lab-synthetic'].includes(value.environment) &&
    value.issuer === 'urn:mwd:fixture:' + value.environment &&
    typeof value.subject === 'string' && /^fixture-[a-z0-9-]{1,64}$/.test(value.subject);
}

// Returns a PLAN only. It never creates a root or writes associations.
// The transaction owner must enforce uniqueness, versions, current consent,
// fresh sessions, and atomic commit before reporting success to any client.
// Null means absence verified under the transaction's locks, not a failed read.
function planAssociation(input) {
  if (!exactRecord(input, ['a', 'b', 'rootA', 'rootB'])) return reject();
  const {a, b, rootA, rootB} = input;
  if (!validIdentity(a) || !validIdentity(b) ||
      a.environment === b.environment ||
      !(rootA === null || validRoot(rootA)) ||
      !(rootB === null || validRoot(rootB))) return reject();

  if (rootA !== null && rootB !== null && rootA !== rootB) {
    return Object.freeze({ok: false, code: 'CONFLICT'});
  }
  if (rootA === null && rootB === null) {
    return Object.freeze({ok: true, action: 'CREATE_ROOT_AND_BOTH'});
  }
  if (rootA !== null && rootB === null) {
    return Object.freeze({ok: true, action: 'ATTACH_B_TO_A', root: rootA});
  }
  if (rootA === null && rootB !== null) {
    return Object.freeze({ok: true, action: 'ATTACH_A_TO_B', root: rootB});
  }
  return Object.freeze({ok: true, action: 'ALREADY_LINKED', root: rootA});
}

// Pure state decision. All times are integer epoch milliseconds from the
// trusted transaction clock. Event names represent independently checked
// server events, not evidence of authentication, consent or commitment.
function planTransition(input) {
  if (!exactRecord(input, ['state', 'event', 'now', 'expiresAt'])) return reject();
  const {state, event, now, expiresAt} = input;
  if (!STATES.includes(state) || typeof event !== 'string' ||
      !Number.isSafeInteger(now) || !Number.isSafeInteger(expiresAt) ||
      now < 0 || expiresAt <= 0) return reject();
  if (TERMINAL.has(state)) return reject();
  if (now >= expiresAt) return Object.freeze({ok: false, code: 'EXPIRED', next: 'EXPIRED'});
  let next;
  switch (event) {
    case 'CANCEL_AUTHORIZED': next = 'CANCELLED'; break;
    case 'REJECT_VERIFIED': next = 'REJECTED'; break;
    case 'PROOF_ACCEPTED':
      if (state === 'PENDING_PROOF') next = 'AWAITING_CONSENT';
      break;
    case 'CONFIRM_TRANSACTION_PLAN':
      // LINKED may be persisted only together with all association writes
      // and audit evidence. This return value is not a committed result.
      if (state === 'AWAITING_CONSENT') next = 'LINKED';
      break;
    default: return reject();
  }
  return next ? Object.freeze({ok: true, next}) : reject();
}

module.exports = Object.freeze({planAssociation, planTransition});
