// DEMO only. Syntax validation is not ownership verification.
export function normalizeRecipient(kind, raw) {
  if (typeof raw !== 'string' || raw.length > 320) return null;
  const value = raw.trim();
  if (kind === 'phone') {
    const phone = value.replace(/[ ().-]/g, '');
    const canonical = /^\d{10}$/.test(phone) ? '+1' + phone : phone;
    return /^\+1[2-9]\d{2}[2-9]\d{6}$/.test(canonical) ? canonical : null;
  }
  if (kind === 'email') {
    if (value.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return null;
    const at = value.lastIndexOf('@');
    return value.slice(0, at) + '@' + value.slice(at + 1).toLowerCase();
  }
  return null;
}
// Never authorize transfers using this client-side result.
// Resolve verified aliases and enforce rate limits on the server.
