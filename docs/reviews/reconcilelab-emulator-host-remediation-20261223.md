# Emulator host remediation proposal
Observed run 51394947004: BLOCKED: missing emulator.
No conclusion about KVM because the prerequisite check stopped early.
Next authorized disposable runner stage:
- Locate sdkmanager and inspect installed SDK package metadata.
- If absent, stop. Otherwise provision official Android SDK emulator package and a pinned compatible x86_64 system image only in the disposable runner, with explicit owner approval.
- Record installed package revisions and verify host acceleration before attempting boot.
- No APK download, compilation, installation, emulator boot or production credentials in this stage.
- Do not change host permissions globally or disable security controls to force success.
- If hosted acceleration is unavailable, consider an isolated local Ubuntu environment with owner approval.
The prior APK was not retained; subsequent runtime acceptance requires a separate protected rebuild.
