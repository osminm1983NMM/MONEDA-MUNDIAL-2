// Isolated adapter: no live banking or Supabase connection.
export function createDemoPayGateway(transport) {
  if (!transport || transport.mode !== 'DEMO' ||
      typeof transport.resolveRecipient !== 'function' ||
      typeof transport.confirmTransfer !== 'function') {
    throw new Error('DEMO transport required');
  }
  return Object.freeze({
    async resolve(intent) {
      if (!intent || intent.mode !== 'DEMO' || intent.asset !== 'MWD') throw new Error('Invalid DEMO intent');
      return transport.resolveRecipient(intent);
    },
    async confirm(intent, confirmationToken, userConfirmed) {
      if (userConfirmed !== true || !intent || intent.mode !== 'DEMO' ||
          intent.asset !== 'MWD' || typeof confirmationToken !== 'string' ||
          !/^[A-Za-z0-9_-]{43}$/.test(confirmationToken)) {
        throw new Error('Explicit DEMO confirmation required');
      }
      return transport.confirmTransfer(intent, confirmationToken);
    }
  });
}
// Client checks are not security boundaries. Server must authenticate sender,
// bind confirmation to recipient, amount and request ID, and enforce expiry,
// atomic ledger updates and replay protection. No transport is supplied here.
