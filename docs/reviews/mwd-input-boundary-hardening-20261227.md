# DEMO input-boundary hardening — isolated candidate

Status: source-only changes; **not integrated into either Android candidate**. No test or build was executed.
Base: f59086ba7f04d5e1c4aed2b2e10a00ab33e5867e.

## Changes
- Pay alias syntax: reject control, invisible and non-ASCII characters. Restrict offline email examples to a conservative ASCII dot-atom subset and DNS-style domain labels; preserve case in the local part, lower-case the domain. Keep the existing NANP phone shape.
- Pay amount: reject non-ASCII and control characters before processing. Preserve ordinary decimal amounts and existing integer limit.
- Pay, remittances and Nexus request identifiers: require exactly 36 characters in addition to the existing UUID-v4 shape. No change to valid synthetic UUIDs.

This is a deliberately limited offline input policy, not ownership verification, deliverability, financial authorization or an international production alias policy. Internationalized emails and non-NANP phones require a separately designed verified-server flow. Existing example.invalid email and the reserved fictional phone retain the intended input syntax.

## Proposed regression cases — not executed
| Case | Expected |
|---|---|
| demo@example.invalid, demo+tag@EXAMPLE.INVALID | Accept; domain lower-case |
| +1 (202) 555-0147 | Accept canonical +12025550147 |
| Empty local segment, double dot, leading/trailing dot | Reject |
| Domain label with leading/trailing hyphen or empty label | Reject |
| Control characters, newline, null, bidi or zero-width characters in alias | Reject |
| Non-ASCII email in this restricted offline demo | Reject; future verified international flow required |
| 25.00 and ordinary leading/trailing ASCII spaces | Preserve existing result |
| Newline or other control character in amount | Reject |
| Exactly formatted 36-character UUID-v4 in all three models | Preserve |
| UUID with trailing whitespace, line terminator or extra character | Reject |

The frozen source manifest and protected-build pins still refer to the original files. **Do not regenerate or bypass the pins silently.** If adopted after the current 25-case run and explicit regression authorization, create a separately reviewed manifest/build revision and pin the new source blobs; re-run the appropriate regression checks. No real money, production database, installed Android app or main-branch change.
