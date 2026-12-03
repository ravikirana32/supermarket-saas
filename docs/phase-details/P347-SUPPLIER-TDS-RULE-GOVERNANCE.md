# P347 — Effective-dated supplier TDS rule governance

## Delivered
- Added tenant-scoped, effective-dated TDS section/rate/threshold rules linked to an active liability account.
- Rule creation requires recent MFA and rejects overlapping enabled effective periods for the same section.
- Added tenant-isolated read API and a preview API that computes incremental annual supplier threshold consumption using integer minor-unit arithmetic and India financial-year boundaries (1 April–1 April).
- Added append-only rule creation evidence and migration/rollback.

## Controls and boundaries
- Rates, thresholds and section descriptions are finance-admin supplied configuration; this phase does not assert that any configured value is current statutory advice.
- The preview is advisory and does not yet replace the payment request's manually supplied TDS values. The next phase must bind an approved rule snapshot to the maker-checker payment request and payment ledger, including lower/nil deduction certificate governance.
- Existing manual TDS withholding and payment maker-checker behavior are preserved.
- PostgreSQL migration/RLS, concurrency, typecheck/build, automated tests and browser acceptance remain owner-deferred.
