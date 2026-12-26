# MWD tracking — authorized 14-case validation result

Owner authorized the 14 synthetic tracking regressions and private network/mount setup in a disposable GitHub-hosted runner.

- Initial attempt: [51873293922](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/51873293922), job 160375337923, failed closed at the private-device prerequisite. Network and private sysfs mount prerequisites passed, but a known host device path was visible. Zero financial tests executed.
- Corrective attempt: [51873602230](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/51873602230), job 160376305103, completed/success. Checkout pinned 931a14a7863ffb66bafac583a8a937053a6f0ed2; original test suite blob 54302ede6ec36316281136679d9e06bd76b7f6a0 unchanged. The retry strengthened the disposable private /dev view; no host device permissions were changed.
- Private read-only device tmpfs and exact pseudo-device/FD-link allowlist passed. Distinct network and mount namespaces, no inherited sockets or extra descriptors, empty capability sets, nonroot/no-new-privileges, sanitized environment and empty private HOME passed.
- Unchanged isolation diagnostic returned ISOLATION_CHECKS_MATCH; sysfs, socket, netlink and proc agree on loopback only; IPv4/IPv6 routes empty; USB absent.
- Source gate returned PINNED_SOURCE_READY, 21 pinned files.
- TAP summary: tests 14, pass 14, fail 0, cancelled 0, skipped 0, todo 0. Covered decimal input, quote arithmetic and lifecycle, receipts, bounds and independent asset simulations.

Result applies to the reviewed candidate and isolated synthetic cases only; no APK built, Android manifest or runtime inspected, hosted system accessed, dependencies replaced, or real financial operation performed. The separate reconciliation-preview draft 8647add16d14aa82c620bf16a89c70637eb35166 is not covered by these results. A fresh protected build and Android acceptance require separate authorization. Do not repeat the 14 cases without a material source or environment change.
