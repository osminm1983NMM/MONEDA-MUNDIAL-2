# Recovery boundary — composed DEMO package (2026-11-30)

The catalog capture `demo-composed-original-rpc-20261130.json` contains exactly 21 public function definitions, matching the read-only baseline fingerprints. This is not a backup of the database or its data. No credentials or customer rows were captured.

- Package composition revalidation: [46452306211](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/46452306211), 4/4 passed. All ten workflows at the same commit reported success. This is a static composition check, not execution of the entire SQL package against an exact replica.
- Preserve the approved Android APK, main branch, and shared DEMO until an authorized change window.
- Before installation: verify an independently recoverable backup by restoration into an isolated database. Recheck all 25 catalog references, six table fingerprints and the real-payment disabled condition. Verify the actual source definitions, privileges and preserved dependencies.
- Prefer rollback within the uncommitted installation transaction. After commit, keep traffic paused until validation succeeds. Never drop merchant settlement links after any new settlement has occurred. If new records exist or traffic resumed, do not restore the former ambiguous payment function; stop affected operations and use a forward correction or a separately approved recovery plan preserving all postings and links.
- A captured function definition cannot restore wallet balances, postings, Auth sessions, data, or service configuration. The old version has documented vulnerabilities: do not reopen it automatically after restoration.
- The next gate is a full baseline-matching isolated rehearsal and recoverable backup evidence. This document authorizes no hosted migration.
