# Canonical local DEMO request and member identifiers — draft, 2026-12-31

Base: `97ff1913d9e46ee1618490ccd5bf0ae3a99f70a0` (the frozen 59-input source candidate is NOT changed). This is a separate source-development branch, not an authorized test or build.

## Static finding and correction

Pay, remittances and Nexus each accepted upper-case or lower-case UUID-v4 text with case-insensitive regular expressions, but preserved the caller's exact spelling. Exact textual comparisons could therefore represent one UUID in two ways. No actual duplicate transfer or funds incident is established. Add one shared, pure boundary that rejects nonconforming IDs and returns the canonical ASCII lowercase representation. All three draft builders reuse it; Pay keeps returning null for invalid input, remittance and Nexus keep throwing their prior errors. No amount, expiry, alias, quote, currency, executable or authorization flag is changed.

Nexus member keys were opaque but the previous validation could accept invisible formatting and non-ASCII lookalikes as distinct member strings. Restrict this *DEMO-only* namespace to 1–128 ASCII characters, initial alphanumeric then alphanumeric/underscore/hyphen. Preserve case exactly for member keys because those are opaque identifiers, not UUIDs; no silent transliteration. Human display names and verified production account identifiers are separate and must not be forced into this demo policy. Existing source examples such as `synthetic-example-member-0` and `synthetic-member-a` fit the alphabet.

## Future regression plan — not executed

| # | Scenario | Intended result |
|---|---|---|
| 1 | Valid lowercase UUID-v4 | Same canonical text |
| 2 | Same UUID with uppercase hex letters | Normalize to the same lowercase text |
| 3 | Wrong version/variant, whitespace, Unicode, newline | Reject |
| 4 | Pay with equivalent upper/lower UUID, same example alias and amount | Identical request ID; fictional cents and false execution flags unchanged |
| 5 | Pay with invalid UUID | Return null |
| 6 | Remittance upper/lower UUID with identical quote | Canonical ID, exact same quote and false execution flag |
| 7 | Local remittance acknowledgment with equivalent UUID casing | Recomputed canonical ID; no payment authorization |
| 8 | Nexus request upper/lower UUID | Canonical ID, identical amount/currency/expiry, nonexecutable |
| 9 | Existing synthetic member key | Accepted unchanged |
| 10 | Member key containing zero-width, bidi, non-ASCII lookalike, newline or disallowed punctuation | Reject |
| 11 | Exact duplicate member commitment in allocation | Reject; no reservation |
| 12 | Forged commitment with forbidden member key or mismatched consent key | Reject |

The existing frozen source manifest and build remain unchanged. Before adoption, re-pin these five changed source paths and the source gate; obtain separate owner approval of a disposable isolated regression suite. Only source syntax was checked. No application modules evaluated, no tests executed, no dependency installed, no APK, no database, no balances, no main branch, no real-money effects. UUID formatting is not a server idempotency guarantee or identity verification.
