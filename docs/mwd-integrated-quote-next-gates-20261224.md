# Integrated quote candidate — next gates (2026-12-24)

New entry: scripts/proposals/MwdIntegratedQuotePreviewApp.manual.jsx at bea9822ea4cdd6cd26c234cbaa2b713e4fe02c2b, based on frozen source 6cd9fa2dce495fb8b787fbc10061268cdc036081. The previous integrated display remains the outer gate. The quote component is shown only after that gate succeeds. No App.js replacement or production integration.

Evidence: 78 checks across original candidate blocks and 20 quote input checks (run 51606388116); 98 cumulative across separate candidates, not a validation of the new entry. Existing protected APK run 51599267188 succeeded but was not retained.

## Proposed integrated acceptance
- Verify the exact approved quote component, arithmetic adapter and transitive imports, and the original integrated display sources.
- Verify successful integrated view keeps all three financial lines and distinctly labels the new scenario and historical reconciliation.
- Verify the integrated gate suppresses the quote panel when the outer gate rejects data.
- Verify default amount, valid fractional input, bounds, invalid pasted amount and recovery; assert no stale amounts, no transfer action or real rates.
- Check scroll and keyboard behavior, font scaling and accessibility on a disposable emulator. This requires rendering; source checks alone do not establish it.
- Stage only in a temporary clone, inspect manifest and native libraries, sign and verify a newly built APK under separate approval. Keep original build unchanged.

## Temporary emulator provisioning (separate authorization required)
Run 51606394601 stopped at missing emulator/emulator. Previous host metadata showed KVM access denied. No permission changes or workaround to host policy.
- Use an administrator-approved ephemeral runner; resolve a trusted preinstalled Android command-line tools executable and Java. Stop if either is missing.
- Use an empty runner-owned temporary SDK and home directory. Obtain emulator, platform-tools and API 34 AOSP x86_64 image only through the official Android SDK distribution mechanism; record versions, package metadata and integrity evidence. No shared SDK write, sudo package installation, credentials or secrets. Review license terms before acquisition; do not accept on owner's behalf without approval.
- Separate acquisition from execution. After provisioning, enter an approved loopback-only namespace, drop privileges, remove environment credentials and confirm no USB. If host policy denies namespace or any prerequisite, stop.
- Run the pinned software boot probe from 31082c7608e9237175a1f663782d0e0f33e0134a with acceleration off. No APK installation in this stage. Confirm boot and cleanup; remove temporary SDK and state.
- If software emulation is unsupported or times out, use a disposable host with administrator-approved KVM access instead. A successful boot does not establish app acceptance.

No tests, downloads, compilation or emulator started by this documentation change. No modifications to Supabase, balances, main, permissions or installed app.
