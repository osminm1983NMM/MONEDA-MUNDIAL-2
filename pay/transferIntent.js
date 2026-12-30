// Local input validation only; no network, balance changes or authorization.
import { normalizeRecipient } from './recipientInput';

import { snapshotDemoRecord } from '../demo-data-boundary';
export function buildTransferIntent(input) {
  let data;
  try { data=snapshotDemoRecord(input,['kind','recipient','amount','requestId']); } catch { return null; }
  const {kind,recipient,amount,requestId}=data;
  const alias = normalizeRecipient(kind, recipient);
  if (!alias || typeof amount !== 'string' || amount.length > 12 || /[^\x20-\x7e]/.test(amount)) return null;
  const value = amount.trim();
  if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ''] = value.split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents) || cents < 1 || cents > 100000000) return null;
  if (typeof requestId !== 'string' || requestId.length !== 36 || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) return null;
  return Object.freeze({ mode: 'DEMO', asset: 'MWD', kind, alias, amountCents: cents, requestId,
    recipientVerified:false,submitted:false,executable:false,realMoney:false,requiresServerAuthorization:true });
}
// Server must independently validate all fields, resolve verified recipient,
// enforce limits and bind idempotency to the authenticated sender.
