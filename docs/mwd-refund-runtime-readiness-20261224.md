# Android DEMO runtime readiness checkpoint — 2026-12-24

Status: source review only. No new diagnostic, test, provisioning, build or device operation executed.

## Evidence
- Run 50926967024 (2026-12-21): the previous ReconcileLAB candidate booted a disposable emulator. Job 157209405441 explicitly used `sudo chmod 666 /dev/kvm`. This is historical evidence for another candidate, not acceptance of the refund candidate.
- Run 51492395596: the runner detected a KVM character device but the effective operator lacked required access.
- Run 51501577206: both ordinary and network-isolated non-root contexts reported no KVM read/write access. The device mode was 0660 and its group was not active in either context. The diagnostic completed successfully, but did not establish emulator readiness.
- Run 51501901787: earlier internal APK compiled and passed binary inspection; it was neither retained nor installed. This does not validate the new refund UI.

## Additional blocker confirmed from historical logs
- Run 51397343863, job 158807307900: the already attempted narrowly scoped group-selection command was denied by the hosted runner's sudo policy. Repeating it unchanged is not a remediation.
- This is an environment authorization problem, not evidence of a defect in the financial application. Do not try alternate privilege escalation or permission workarounds to circumvent the runner restriction.
- The source and synthetic financial validation workflows do not depend on KVM. Their approvals can be requested together and their runs can proceed independently of the emulator issue.
- For runtime acceptance, obtain a supported disposable host with access granted by its administrator, or independently evaluate an approved software-only emulator path. Neither has been verified ready. No physical phone or production host is authorized.

## Acceptance sequence
1. Obtain separate approval and run the frozen refund source validation and 12 synthetic financial checks.
2. Obtain separate build approval tied to the successful validation run. Require both v2 and v3 signatures, exact source provenance and restricted manifest permissions.
3. Review supported runner configuration with the host/provider. Do not reuse world-writable KVM permissions, run the app as root or attach a physical device. Prefer a disposable runner with narrowly scoped KVM access and independently verified network isolation. If these conditions cannot be established, stop rather than bypass the gate.
4. Verify the host and emulator readiness before attempting an approved runtime session. The APK must be built and inspected in the same protected session or transferred via a separately approved verified artifact process.
5. On a separately authorized disposable emulator only, verify installation, launch, 23 expected fixture labels, force-stop/relaunch and independent visual/crash review. Do not infer real payment or production readiness.
6. Keep the digital scenario validation in its separate branch and run only with separate authorization; it is not a prerequisite for remittance DEMO source validation.

No changes to main, production databases, real balances, installed app, or permission configuration are authorized by this checkpoint.
