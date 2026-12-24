# Isolation remediation — proposed acceptance contract
Evidence: run 51638396655, job 159614709788. Socket, netlink and proc agree; sysfs differs. The mount namespace explanation remains a hypothesis.

Preferred environment: a disposable, administrator-provisioned Linux runner with private network and mount namespaces and a sysfs instance associated with its network namespace. Provisioning is outside the existing read-only authorization; no mount, permission, group, SDK or host changes are authorized by this document.

Acceptance: rerun the unchanged pinned diagnostic bca012894b935cd497f0920e0858ce120440730c only with approval of the specific environment. Require all original booleans, including sysfs consistency, to pass. Confirm no inherited connected sockets, no host device access, no credentials, and no external network routes. Reject if any prerequisite is unknown. Do not waive sysfs or modify host policy. A successful diagnostic alone does not establish Android readiness.

Parallel closure: retain the frozen 12 JavaScript and 8 Python cases and their original authorization; verify source pins and runner prerequisites before executing in an approved environment. Keep Android SDK licensing and emulator provisioning as a separate blocked track. No tests, builds, installations or permission changes performed by this documentation commit.
