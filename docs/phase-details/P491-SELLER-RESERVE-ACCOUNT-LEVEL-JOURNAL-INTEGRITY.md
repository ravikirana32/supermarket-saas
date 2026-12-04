# P491 — Seller reserve account-level journal integrity

## Delivered
- Added a bounded tenant-filterable diagnostic for exact reserve hold debit/credit account mapping and amount.
- Added confirmed release checks for reserve liability debit, cash-clearing credit and recovery receivable credit amounts.
- Added historical 1010-to-1020 reclassification amount checks.
- Added Superadmin account-level diagnostic visibility and issue codes.
- Diagnostic is read-only and does not post, repair or mutate journals.

## Validation
- Regression contract authored, not executed.
- PostgreSQL query plan, RLS, API, TypeScript/build and browser acceptance remain owner-deferred.
- GAP-182 remains PARTIAL.
