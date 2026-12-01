# Portfolio regression evidence — 2026-12-01

Node.js v22.16.0, isolated local workspace, synthetic fixtures, no network requests. The four module files and four test files were checked against their Git blob hashes from the candidate branch. Existing HTTP test blob cc131cd3a3ec93c593178e76fefafae134b107e4; existing service test blob d80b50a50de4c3bb3be1eb6b6f2b1cc466216774. New boundary test blobs 0c8e1e51528401f73737e30136da0b9dda4aee2f and dc827116ec13af57df145f0f413a74234b04926e.

Command: `node --test tests/financial/*.test.cjs` in the isolated workspace containing only these four test files.

Results: projection boundary 5, existing HTTP 8, integration boundary 6, existing service 6. Total 25 passed, 0 failed, 0 skipped. This is a focused regression of the portfolio correction, not the entire repository suite or a hosted service/device acceptance. No database or main changes, no new APK, no financial activation.
