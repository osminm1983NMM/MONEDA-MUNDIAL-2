'use strict';

// Isolated fixture policy: session revocation and stale-read suppression.
// No production imports, provider calls, tokens, network, SQL or financial data.
// Closing a local view is NOT proof of remote session revocation.
const fixture = v => typeof v === 'string' && /^fixture-[a-z0-9-]{1,64}$/.test(v);
const integer = v => Number.isSafeInteger(v) && v >= 0;
const deny = () => Object.freeze({ok:false,code:'REQUEST_REJECTED'});

function createSyntheticSessionBoundary() {
  let generation = 0, active = null, closed = false;
  const pending = new Map();
  let readSequence = 0;
  const invalidate = () => {
    active = null;
    pending.clear();
    if (generation === Number.MAX_SAFE_INTEGER) {
      closed = true;
      return false;
    }
    generation++;
    return true;
  };

  // Called by a trusted fixture adapter after independent fresh verification.
  // A locally closed session identifier must not be reactivated by a late event.
  // No passwords or recovery codes are processed by this module.
  const retired = new Set();
  function activateFixture(session) {
    if (!session || !fixture(session.id) || !integer(session.expiresAt) ||
        session.expiresAt === 0 || session.verified !== true || closed ||
        retired.has(session.id)) return deny();
    if (active) retired.add(active.id);
    if (!invalidate() || retired.has(session.id)) return deny();
    active = Object.freeze({id:session.id,expiresAt:session.expiresAt});
    return Object.freeze({ok:true});
  }

  function current(now) {
    if (!integer(now) || closed || !active) return false;
    if (now >= active.expiresAt) {
      retired.add(active.id);
      invalidate();
      return false;
    }
    return true;
  }

  function beginRead(now) {
    if (!current(now)) return deny();
    if (readSequence === Number.MAX_SAFE_INTEGER || pending.size >= 128) return deny();
    const id = ++readSequence;
    const ticket = Object.freeze({id,generation,sessionId:active.id});
    pending.set(id,ticket);
    return Object.freeze({ok:true,ticket});
  }

  // This gate only suppresses obsolete results; it does not authorize a resource.
  // Server-side authorization must be checked separately for each operation.
  function acceptRead(ticket, now) {
    if (!current(now) || !ticket || pending.get(ticket.id) !== ticket ||
        ticket.generation !== generation || ticket.sessionId !== active.id) return deny();
    pending.delete(ticket.id);
    return Object.freeze({ok:true});
  }

  function cancelRead(ticket) {
    if (ticket && pending.get(ticket.id) === ticket) pending.delete(ticket.id);
  }

  function closeLocal() {
    if (active) retired.add(active.id);
    invalidate();
    return Object.freeze({ok:true,remoteRevocation:'UNCONFIRMED'});
  }

  // Trusted fixture event only. Events for a previous session must not close
  // a different active session. Authoritative provider validation is external.
  function revokeFixture(sessionId) {
    if (!fixture(sessionId)) return deny();
    retired.add(sessionId);
    if (active && active.id === sessionId) invalidate();
    return Object.freeze({ok:true});
  }

  // No persisted credentials or sensitive projections. A new process starts
  // closed; all sessions require verification again. Retired identifiers here
  // are process-local only, not an authoritative or durable revocation list.
  return Object.freeze({activateFixture,beginRead,acceptRead,cancelRead,closeLocal,revokeFixture});
}
module.exports = Object.freeze({createSyntheticSessionBoundary});
