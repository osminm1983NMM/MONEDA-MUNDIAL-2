// Isolated adapter: no live banking or Supabase connection.
import { buildTransferIntent } from './transferIntent';

const FIELDS = ['mode','asset','kind','alias','amountCents','requestId'];
function reviewDemoIntent(intent) {
  if (!intent || Object.getPrototypeOf(intent) !== Object.prototype ||
      Reflect.ownKeys(intent).length !== FIELDS.length ||
      !FIELDS.every(k => Object.hasOwn(intent,k) &&
        Object.hasOwn(Object.getOwnPropertyDescriptor(intent,k),'value')) ||
      intent.mode !== 'DEMO' || intent.asset !== 'MWD' ||
      !Number.isSafeInteger(intent.amountCents) ||
      intent.amountCents < 1 || intent.amountCents > 100000000) {
    throw new Error('Invalid DEMO intent');
  }
  // Reuse the canonical intent builder rather than trusting a caller's flags.
  const cents = intent.amountCents;
  const amount = String(Math.floor(cents / 100)) + '.' + String(cents % 100).padStart(2,'0');
  const reviewed = buildTransferIntent({
    kind: intent.kind, recipient: intent.alias, amount, requestId: intent.requestId
  });
  if (!reviewed || !FIELDS.every(k => reviewed[k] === intent[k])) {
    throw new Error('Invalid DEMO intent');
  }
  return reviewed;
}

export function createDemoPayGateway(transport) {
  if (!transport || transport.mode !== 'DEMO' ||
      typeof transport.resolveRecipient !== 'function' ||
      typeof transport.confirmTransfer !== 'function') {
    throw new Error('DEMO transport required');
  }
  const resolveRecipient = transport.resolveRecipient.bind(transport);
  const confirmTransfer = transport.confirmTransfer.bind(transport);
  function requireDemoTransport() {
    if (transport.mode !== 'DEMO') throw new Error('DEMO transport required');
  }
  return Object.freeze({
    async resolve(intent) {
      requireDemoTransport();
      return resolveRecipient(reviewDemoIntent(intent));
    },
    async confirm(intent, confirmationToken, userConfirmed) {
      requireDemoTransport();
      if (userConfirmed !== true || typeof confirmationToken !== 'string' ||
          !/^[A-Za-z0-9_-]{43}$/.test(confirmationToken)) {
        throw new Error('Explicit DEMO confirmation required');
      }
      return confirmTransfer(reviewDemoIntent(intent), confirmationToken);
    }
  });
}
// Client checks are not security boundaries. Server must authenticate sender,
// bind confirmation to recipient, amount and request ID, and enforce expiry,
// atomic ledger updates and replay protection. No transport is supplied here.
