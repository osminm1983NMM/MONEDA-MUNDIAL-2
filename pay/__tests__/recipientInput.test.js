import { normalizeRecipient } from '../recipientInput';
import { buildTransferIntent } from '../transferIntent';
import { encodePaymentRequest, decodePaymentRequest } from '../paymentRequest';

const id = '12345678-1234-4234-8234-123456789abc';
const token = 'A'.repeat(43);
describe('Pay DEMO inputs', () => {
  test('normalizes NANP phone', () => expect(normalizeRecipient('phone', '(301) 555-0123')).toBe('+13015550123'));
  test('rejects malformed phone', () => expect(normalizeRecipient('phone', '123')).toBeNull());
  test('normalizes email domain', () => expect(normalizeRecipient('email', 'User@EXAMPLE.COM')).toBe('User@example.com'));
  test('rejects malformed email', () => expect(normalizeRecipient('email', 'a@@example.com')).toBeNull());
  test('converts amount exactly', () => expect(buildTransferIntent({kind:'phone',recipient:'3015550123',amount:'12.34',requestId:id}).amountCents).toBe(1234));
  test.each(['0','-1','1.001','1000000.01','1e3'])('rejects amount %s', amount => expect(buildTransferIntent({kind:'phone',recipient:'3015550123',amount,requestId:id})).toBeNull());
  test('rejects invalid request ID', () => expect(buildTransferIntent({kind:'phone',recipient:'3015550123',amount:'1',requestId:'bad'})).toBeNull());
  test('QR round trip', () => expect(decodePaymentRequest(encodePaymentRequest(token))).toEqual({mode:'DEMO',token}));
  test('rejects foreign QR', () => expect(decodePaymentRequest('https://example.com')).toBeNull());
});
