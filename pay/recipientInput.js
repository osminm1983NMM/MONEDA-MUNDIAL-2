// DEMO-only alias syntax validation, not ownership verification.
// Accept a conservative ASCII subset for offline examples. Internationalized
// email and non-NANP phone aliases must be handled by a verified server flow.
export function normalizeRecipient(kind, raw) {
  if (typeof raw !== 'string' || raw.length > 320 || /[^\x20-\x7e]/.test(raw)) return null;
  const value = raw.trim();
  if (kind === 'phone') {
    const phone = value.replace(/[ ().-]/g, '');
    const canonical = /^\d{10}$/.test(phone) ? '+1' + phone : phone;
    return /^\+1[2-9]\d{2}[2-9]\d{6}$/.test(canonical) ? canonical : null;
  }
  if (kind === 'email') {
    if (value.length > 254) return null;
    const at = value.indexOf('@');
    if (at < 1 || at !== value.lastIndexOf('@') || at > 64) return null;
    const local = value.slice(0, at);
    const domain = value.slice(at + 1);
    // Dot-atom subset: no empty segments, controls or quoted strings.
    if (!/^[A-Za-z0-9!#$%&'*+\/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+\/=?^_`{|}~-]+)*$/.test(local)) return null;
    const labels = domain.split('.');
    if (labels.length < 2 || !labels.every(label =>
      /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(label)
    ) || /^\d+$/.test(labels[labels.length - 1])) return null;
    return local + '@' + domain.toLowerCase();
  }
  return null;
}
// Never authorize transfers using this client-side result.
// Resolve verified aliases and enforce rate limits on the server.
