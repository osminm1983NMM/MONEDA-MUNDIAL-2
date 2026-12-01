# Portfolio contract boundary regression evidence — 2026-12-01

Node.js v22.16.0, isolated local workspace. Three files reconstructed from GitHub connector contents and their Git blob IDs verified with git hash-object:

- financial-sandbox/digital-coin-portfolio.cjs: 3b1d91ec52465b2738f71672321f6e324a415075
- financial-sandbox/digital-coin-portfolio-contract.cjs: 386bd94d9405a8d6eeffb5375e23924b8ba48ad4
- tests/financial/digital-coin-portfolio-contract-boundary.test.cjs: 0c8e1e51528401f73737e30136da0b9dda4aee2f

Command: `node --test tests/financial/digital-coin-portfolio-contract-boundary.test.cjs`.

Result: 5 tests passed, 0 failed, 0 skipped. Valid projection, duplicate quote rejection, zero Digital rejection, zero Coin rejection, and exclusion of another owner's quote. Synthetic ledger fixtures only. Full repository regression, hosted integration and device acceptance not performed. No production, database, or main changes.
