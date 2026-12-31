// Local input validation only; no network, balance changes or authorization.
import { normalizeRecipient } from './recipientInput';

import { snapshotDemoRecord, canonicalDemoRequestId } from '../demo-data-boundary';
export function buildTransferIntent(input) {
  let data;
  try { data=snapshotDemoRecord(input,['kind','recipient','amount','requestId']); } catch { return null; }
  const {kind,recipient,amount,requestId:rawRequestId}=data;
  const alias = normalizeRecipient(kind, recipient);
  if (!alias || typeof amount !== 'string' || amount.length > 12 || /[^\x20-\x7e]/.test(amount)) return null;
  const value = amount.trim();
  if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ''] = value.split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents) || cents < 1 || cents > 100000000) return null;
  const requestId=canonicalDemoRequestId(rawRequestId);
  if (requestId===null) return null;
  return Object.freeze({ mode: 'DEMO', asset: 'MWD', kind, alias, amountCents: cents, requestId,
    recipientVerified:false,submitted:false,executable:false,realMoney:false,requiresServerAuthorization:true });
}
// Server must independently validate all fields, resolve verified recipient,
// enforce limits and bind idempotency to the authenticated sender.
