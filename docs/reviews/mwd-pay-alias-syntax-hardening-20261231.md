# Pay: strict local phone alias syntax, draft 2026-12-31

Source basis `97ff1913d9e46ee1618490ccd5bf0ae3a99f70a0`. Isolated proposal branch only. No integration into the exact 59-pin remittance candidate, no network, no transfer or recipient ownership verification.

## Source-reviewed defect
The previous validator stripped spaces, parentheses, dots and hyphens anywhere before checking a NANP number. For example, `((202))555-0147` and `202--555-0147` would reduce to a syntactically valid fictional alias. This is a presentation/validation issue in the DEMO, not a proven production exploit or payment issue.

## Proposed change
`pay/recipientInput.js` blob `dc02d5ce959b3ba03efd8b206089d5ae4ca67e7a` checks the format first (compact, consistently grouped, or balanced parentheses with standard hyphen). It retains standard +1 and national representations and fictional example identity; repeated/mixed national separators and malformed parentheses are rejected. The intended stricter presentation grammar is a design decision; uncommon formats that used to normalize may now be rejected. Email logic and all non-executable intent safeguards are unchanged.

## Verification
`scripts/proposals/check-mwd-pay-alias-syntax-22-20261231.draft.cjs` blob `5466ce45629d531b67f425daefa8efb0cf27a860`: 22 planned cases (8 accepted representations, 10 rejected representations, 2 email regressions, 2 fictional transfer-intent boundaries). Exact three source blobs pinned; no external imports; isolated network namespace and no inherited sockets required. Only syntax parsing of the proposal and harness was performed. No tests executed; separate owner approval required. No candidate APK, funds, Supabase or main branch changed.

Do not merge this proposal with the current 59-pin audited source without a new manifest and explicitly authorized validation. Remittances remain the priority; this is independent work on the Pay pillar.
