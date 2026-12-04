# DEMO — isolated partial restoration evidence, 2026-12-03

Scope: DEMO data only. Evidence from operator's Termux screenshots and independent read-only queries to the configured DEMO Supabase source. No hosted mutations.

- Encrypted dump decrypted successfully; PostgreSQL archive inventory readable; two copies matched the original ciphertext byte-for-byte.
- Local PostgreSQL 18.2 cluster, Unix socket only, created in private application storage. Archive inventory: 83 TABLE DATA entries, including 42 application tables.
- Initial restore failed due to missing role. After creating local NOLOGIN role placeholders, transactional partial restore succeeded using no-owner, no-acl, and Vault exclusions. The original encrypted archive was preserved.
- Local and hosted counts matched: 42 application tables, 5 users, 5 wallets, 32 operations and 23 conversions. Zero orphan wallet/profile owner links in the checked queries.
- At approximately 10:12 EST, the operator's screenshot showed 42 / PASS: DATOS IDENTICOS. The aggregate SHA-256 of sorted application table names, row counts and canonical JSONB row digests matched the independently queried hosted source. No raw data, credentials or digests are included in this record.
- This verifies application row-data equivalence at the compared observations, not a common transactional recovery point for all managed schemas or exact structural equivalence. The local PostgreSQL version differs from the hosted version.

## Outstanding gates

Full recovery remains unverified: supabase_vault extension unavailable locally; Vault excluded, original ownership/ACLs and role attributes not restored, auth functional recovery and managed schema data equivalence not certified, Storage objects and service configuration not validated. Do not deploy hosted security changes or mark production ready on the basis of this partial success. A compatible isolated Supabase environment and independently verified complete recovery remain required.

Preserve encrypted backups privately, stop the isolated server when not in use, and protect the decrypted local database. Do not publish secrets or backup files. No new paid services authorized.
