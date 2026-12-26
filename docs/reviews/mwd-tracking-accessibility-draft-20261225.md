# Offline tracking accessibility draft — 2026-12-25

Base: frozen candidate 682951d52e6a3ccc03c4b4b4ab69b1343e70e6a3.
This is an independent draft, not the candidate awaiting Android runtime acceptance.
No unit, UI, compilation or device tests were executed. Do not merge or issue APK without separate approval and updated source pins.

## Changes
- OfflineRemittanceTracking.js: shared presentation-only Pressable control with a minimum 48-unit height, explicit disabled/selected state, stable identifiers, bilingual accessibility labels, keyboard input hint, live announcements for invalid/pending amounts, status and local receipt messages. Synthetic receipt removal labels include the fictional reference to distinguish records. Amount presets, scenario choices and receipt filters expose selected state.
- OfflineTrackingApp.js: stable identifiers for title, offline banner and pending-validation notice.
- OfflineDigitalAssetsPreview.js: independent headings and safety notice identifiers; blocked state announced. No changes to the displayed financial assumptions or arithmetic.

All original state handlers and quotation/receipt helpers remain in use. No change to JS financial modules, API credentials, Supabase, balances, dependency lock, Expo configuration, main branch or installed application. The screen uses fictional USD/HNL values and independent digital-asset demonstrations only.

## Acceptance checklist (pending, not executed)
1. Verify 48-unit minimum control target and readable text at large Android font scale.
2. Verify equivalent English/Spanish labels and screen reader traversal.
3. Verify stable identifiers are actually exposed in Android UI hierarchy, including dynamically named preset, filter, history and receipt records.
4. Verify disabled controls cannot trigger callbacks, including invalid and unapplied amount; enabled controls can.
5. Verify selected preset, scenario and receipt filter are visually distinguishable and announced.
6. Verify live announcements for amount errors, pending quote, order status and receipt updates without excessive repetition.
7. Verify each synthetic deletion is uniquely identified; no real-money actions.
8. Repeat previous 13 synthetic runtime checks on this new draft only after isolating/repinning and receiving approval. The current 13-check frozen-candidate software-emulator workflow is unaffected.

Known limitations: the Android runtime selectors, text scaling, Pressable rendering and screen-reader announcements are estimates based on source changes. No proof of runtime behavior or accessibility compliance until empirical validation.
