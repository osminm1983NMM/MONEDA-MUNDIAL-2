# Local Ubuntu Android readiness — read-only handoff (draft)

Prepared as a parallel route when hosted emulator infrastructure is unavailable. Script: scripts/proposals/mwd-local-ubuntu-readiness.manual.sh, exact blob 850d9511603e2670815c314d5a6631fe02cdb1ce. It is manually authorized, not attached to a workflow and not executed in this turn.

When Osmin is at his Ubuntu computer, first open the terminal normally (not sudo), obtain the reviewed script from the development repository and run:
```bash
bash mwd-local-ubuntu-readiness.manual.sh MWD_LOCAL_READONLY_READINESS_AUTHORIZED
```
It reports only bounded booleans, architecture, available RAM/disk and whether the usual Android SDK/KVM paths exist or are accessible. No username, secret, account, file path or serial number is emitted. It does not launch adb, open the KVM device, attach to the phone, install packages, make network requests or write configuration. Availability is not proof of successful hardware acceleration or boot.

Use the inventory to choose one next action:
- Existing SDK and accessible KVM: separately authorize an isolated disposable emulator boot, then protected local validation of a verified internal APK.
- Missing SDK/tools or insufficient capacity: prepare specific installation steps with Osmin before making any system changes. No sudo or credential action until he authorizes the exact change.
- Physical phone testing only as a separate explicitly approved development-device action; no modification of the current installed app, no replacement of a real account or production configuration.
- If computer intervention is delayed, continue isolated server/financial development; do not keep automatically relaunching a failing hosted emulator.

The frozen candidate and the integrated draft build gate stay untouched. Hosted TCG run 51878123811 is independent. No APK distribution or real financial service is authorized by the inventory.
