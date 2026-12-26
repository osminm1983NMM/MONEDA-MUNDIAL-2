// DEMO only. QR payload carries an opaque server-issued token, not money or credentials.
const PREFIX = 'mwd-demo:pay:';
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

export function encodePaymentRequest(token) {
  if (typeof token !== 'string' || !TOKEN.test(token)) return null;
  return PREFIX + token;
}

export function decodePaymentRequest(payload) {
  if (typeof payload !== 'string' || payload.length !== PREFIX.length + 43 || !payload.startsWith(PREFIX)) return null;
  const token = payload.slice(PREFIX.length);
  return TOKEN.test(token) ? Object.freeze({ mode: 'DEMO', token }) : null;
}

// Server must issue unpredictable tokens, validate expiry and intended use,
// resolve recipient and amount, and enforce atomic redemption and idempotency.
// Scanning must never trigger a transfer without explicit confirmation.
