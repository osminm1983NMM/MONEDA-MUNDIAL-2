// Client-side checks for a DEMO account projection, not ledger reconciliation.
// Independent database reads are not an atomic ledger snapshot.
export function availableWalletCents(wallet) {
  if (!wallet || !Number.isSafeInteger(wallet.balance_cents) ||
      !Number.isSafeInteger(wallet.reserved_cents) || wallet.balance_cents < 0 ||
      wallet.reserved_cents < 0 || wallet.reserved_cents > wallet.balance_cents) return null;
  return wallet.balance_cents - wallet.reserved_cents;
}

export function validateAccountProjection(actor, wallet, history, role) {
  if (typeof actor !== 'string' || !actor || wallet?.user_id !== actor ||
      !/^MWD-[A-F0-9]{16}$/.test(wallet.account_code || '') ||
      availableWalletCents(wallet) === null || !Array.isArray(history) ||
      history.length > 50 || (role != null && role.user_id !== actor))
    throw Error('ACCOUNT_PROJECTION_INVALID');
  const seen = new Set();
  for (const row of history) {
    if (!row || (row.source_user_id !== actor && row.destination_user_id !== actor) ||
        typeof row.id !== 'string' || !row.id || seen.has(row.id) ||
        !Number.isSafeInteger(row.amount_cents) || row.amount_cents <= 0 ||
        typeof row.created_at !== 'string' || !Number.isFinite(Date.parse(row.created_at)))
      throw Error('ACCOUNT_HISTORY_INVALID');
    seen.add(row.id);
  }
  return Object.freeze({wallet: Object.freeze({...wallet}),
    history: Object.freeze(history.map(row => Object.freeze({...row}))),
    role: role?.role || null});
}
