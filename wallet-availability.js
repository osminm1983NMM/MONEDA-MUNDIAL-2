'use strict';
// Amounts are integer cents. Missing or inconsistent data must not enable spending.
function availableWalletCents(wallet) {
  if (!wallet || !Number.isSafeInteger(wallet.balance_cents) ||
      !Number.isSafeInteger(wallet.reserved_cents) || wallet.balance_cents < 0 ||
      wallet.reserved_cents < 0 || wallet.reserved_cents > wallet.balance_cents) return null;
  return wallet.balance_cents - wallet.reserved_cents;
}
function canPrepareWalletOperation(wallet, cents, samePending = false) {
  if (!Number.isSafeInteger(cents) || cents < 1) return false;
  // Recovery uses the original request ID; the server decides whether it was processed.
  if (samePending === true) return true;
  const available = availableWalletCents(wallet);
  return available !== null && cents <= available;
}
// Only an explicitly verified snapshot for the same actor can authorize new spending locally.
function canStartVerifiedWalletOperation(wallet, actorId, cents) {
  return typeof actorId === 'string' && actorId.length > 0 &&
    wallet?.user_id === actorId && canPrepareWalletOperation(wallet, cents);
}
module.exports = { availableWalletCents, canPrepareWalletOperation, canStartVerifiedWalletOperation };
