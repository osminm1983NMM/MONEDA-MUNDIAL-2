# Moneda Mundial 2.0 — unified tracking and local quote review (2026-12-30)

Source-only continuation of af6ee7cf8612e510bac4025a585dfdad6454265f. No tests, Android build, emulator, external financial operation or deployment executed.

## Integration
- The tracking quote bundle preserves the existing order quote shape and additionally projects exact principal, fee, total, destination amount, rational FX rate, rounding policy and non-executable flags from the same synthetic FX result. The display header uses the actual bundle terms instead of independent literal amounts.
- The local review receives the tracking view and terms. A strict local binding validates exact fields, USD/HNL, quote status, no tracked events, order reference and revision, equal amounts, false authorization flags and exact recalculated arithmetic. It creates a deterministic distinct local UUID per revision. A quote mismatch makes opening, acknowledging and consuming the review unavailable.
- The local quote calculation now uses exact integer half-up rounding to the HNL minor unit, matching the existing tracking model instead of truncating fractional minor units. The fixed 25 HNL/USD, USD 2 fee and displayed example behavior are unchanged. This is illustrative; no real exchange rate is verified. The shared FX arithmetic now rejects trailing newline in rate fields as well.
- The review adapter checks the snapshot request ID plus all amount and rate fields against the binding, and verifies the consumed result before showing local completion. The prior amount-pending/status-transition invalidation and local one-minute review window remain. Simulated scenario advancement remains independent of real consent/payment, as before.

## Integration and evidence boundary
The future manifest now contains 41 application source files and 52 total pinned inputs. The protected build checksum list includes the new binding module. The previous unexecuted 16-case data-boundary proposal was repinned to the new quote and review-session sources; the 18-case asset/Intelligence proposal and historical approvals are unchanged. The existing Android plan remains 51 UI cases, not executed. A future runtime workflow must be separately reviewed and authorized before activation.

A new inactive 12-case proposal `scripts/proposals/check-mwd-tracking-review-binding-20261230.draft.cjs` covers quote compatibility, custom decimal input, separate order/revision identity, bilingual binding stability, mismatched amounts/rate/status, half-up parity and one-use completion. It pins the exact relevant sources and is not imported by the app or connected to CI. Invocation requires separate owner approval and verified disposable isolation. No test pass or production readiness is claimed.

No Supabase, real balances, main-branch change, signing key, physical device or production account operation occurred.
