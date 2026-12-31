# DEMO remittance draft generation — development proposal (2026-12-31)

Base: `7ad6ecfcfe62b0a7f0b37fe8eb093b7234bfe019`, with 24/24 isolated regression evidence from December 30. That evidence is historical and pinned to its original source blobs.

## Static finding
A queued action could see equal order revision, lifecycle step and exact draft text after the text changed and then returned to its earlier representation (A → B → A). A save could therefore appear fresh even though the user edited or restored the amount in between. A queued advance, calculate, restore, preset, scenario selection or reset likewise lacked a draft-generation boundary. This is a synthetic UI race hypothesis identified by source inspection, not a verified real-money incident.

## Scope of the change
- Add an immutable draft generation counter per order. It advances for every actual draft text change, including restoration or normalization; a fresh order safely resets the generation with a new order revision.
- Require both the displayed order and draft generation for button actions and receipt saves. Text input still accepts consecutive keystrokes from the same order even before React rerenders. Historical receipt removal and clearing remain independent of draft changes and retain their existing receipt-session identity guard.
- Include the generation in the React quote-review component key so an edit-return cycle cannot preserve a stale local review acknowledgment. Native control IDs, quote arithmetic, order IDs, status transitions, receipt capacity, localization, and other pillars are unchanged.
- Adapt the two previous 12-case manual suites to the explicit draft-generation contract and add eight manual regression cases. All 32 passed in the separately owner-authorized isolated local execution on 2026-12-31, pinned to source commit `1c7c76354e3d1c4cda0cc779e5e8298221a61208`. See [32-case execution evidence](mwd-remittance-draft-generation-32-evidence-20261231.md). No build was run. React remount and native behavior still need separately authorized runtime validation.
- No workflow, authorization marker, Supabase, balance, release, Android APK or main branch modification.

## Parallel Android status (read-only)
GitHub Actions run [52767244378](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/52767244378) reported successful protected internal APK build on December 30. The independent original-25 runtime recovery [52781521888](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/52781521888) ended in failure; job 163371367931 failed at the build/runtime step after successful approval verification and tool setup. Earlier recorded source evidence describes exit 137 before installation; exact root cause remains unconfirmed. Do not treat the protected build as an installable or runtime-accepted APK.

The 51-case integrated runtime stage remains blocked by successful original-25 recovery and separate approval. This development proposal does not change its frozen source or gate. A future build containing this change must re-pin all affected input files and independently validate the resulting candidate.
