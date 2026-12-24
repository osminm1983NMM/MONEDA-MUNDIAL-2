# Independent synthetic capture audit validation — 2026-12-24

Owner authorization: da1ac66013df8edfaebad2c5cf33038641281050.
Frozen revision: 74e0eb968abaf5dbd81d9af23cf2481e10856dbb.
Original GitHub run 51624712799 remains blocked at the network namespace gate; no rerun or permission change.

The same three source files were copied into a temporary independent Python computation sandbox and verified against exact Git blob hashes:
- check-mwd-capture-bundle-12.manual.py: 924c1564879b0a6f145d07b005c4fa930cc61f01
- audit-mwd-combined-capture-bundle.manual.py: ba7db88b058343f1d04783779ac58a05e02f109e
- review-mwd-combined-quote-ui.manual.py: 584b385a0468c008a5101cc7b2de9a007ac184a7

Execution: Python 3.13.5, nonroot, disposable temporary directory, minimal environment, no inherited extra descriptors, process-local seccomp filter inherited by subprocesses. Socket creation and network-related syscalls denied, including io_uring; IPv4, IPv6 and Unix socket creation denial checked before executing tests. This was process-level isolation, not a GitHub network namespace. No server permissions altered.

Observed output:
```
PROCESS_NETWORK_DENIAL_VERIFIED: IPv4 IPv6 Unix socket creation denied
NONROOT: True
test_01_complete_synthetic_bundle ... ok
test_02_wrong_manifest_digest ... ok
test_03_wrong_apk ... ok
test_04_false_acceptance_claim ... ok
test_05_duplicate_json_key ... ok
test_06_changed_xml ... ok
test_07_changed_png ... ok
test_08_png_crc_even_with_new_digest ... ok
test_09_png_geometry ... ok
test_10_extra_file ... ok
test_11_out_of_order ... ok
test_12_wrong_amount_even_with_new_digest ... ok
Ran 12 tests in 12.165s
OK
Exit code: 0
```

12/12 synthetic cases passed independently; cumulative 122 passes across distinct frozen revisions and environments. This record is a transcription of independent execution, not a successful GitHub Actions run. No actual APK, emulator, real UI evidence or financial data accessed. No new SDK licenses accepted. No Supabase, balances, host permission, main branch or installed application changes. Android runtime acceptance remains pending.
