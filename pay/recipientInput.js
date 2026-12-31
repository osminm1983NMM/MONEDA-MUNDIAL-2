// DEMO-only alias syntax validation, not ownership verification.
// Accept a conservative ASCII subset for offline examples. Internationalized
// email and non-NANP phone aliases must be handled by a verified server flow.
export function normalizeRecipient(kind, raw) {
  if (typeof raw !== 'string' || raw.length > 320 || /[^\x20-\x7e]/.test(raw)) return null;
  const value = raw.trim();
  if (kind === 'phone') {
    // Validate the presentation first. Stripping arbitrary punctuation would
    // otherwise turn malformed values (including misplaced parentheses) into
    // valid-looking aliases. This is syntax only, never recipient ownership.
    const hasCountryPrefix = value.startsWith('+1');
    const national = hasCountryPrefix ? value.slice(2).replace(/^[-. ]/, '') : value;
    const compact = /^\d{10}$/.test(national);
    const grouped = /^\d{3}([ .-])\d{3}\1\d{4}$/.test(national);
    const parenthesized = /^\(\d{3}\) ?\d{3}-\d{4}$/.test(national);
    if (!compact && !grouped && !parenthesized) return null;
    const phone = national.replace(/[ ().-]/g, '');
    const canonical = '+1' + phone;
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
