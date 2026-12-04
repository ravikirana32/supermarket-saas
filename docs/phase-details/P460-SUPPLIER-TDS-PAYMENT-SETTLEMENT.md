# P460 — Supplier TDS challan payment settlement

Date: 2026-12-04  
Status: Source delivered; migration/runtime validation pending  
Section: F  
Gap: GAP-204 (remains PARTIAL)

## Delivered
- Added outstanding supplier TDS liability balances derived from posted supplier-payment and prior TDS-settlement journals, scoped to configured TDS liability accounts.
- Added challan/payment-referenced TDS payment requests with payment date, bank asset account and allocations to TDS liability account IDs.
- Requires recent-MFA finance journal-manage permission, independent maker-checker approval and revalidation of outstanding liability before posting.
- Approval posts a balanced liability-debit/bank-credit journal in the same tenant transaction; exact integer arithmetic prevents allocation rounding/overflow.
- Adds tenant RLS, immutable allocation rows, append-only events and guarded one-way request state transitions.
- Store Admin exposes outstanding TDS accounts, payment request creation and approval/rejection.

## Important limitation
This records a tax payment already made externally. It does not initiate a bank transfer, verify challan/CIN with the Income Tax Department, calculate statutory TDS rates, or file Form 26Q/24Q. Tax-owner review remains required.

## Validation
- Focused source contract authored: `backend/api/scripts/p460-supplier-tds-payment-settlement-contract.test.mjs`.
- Contract execution, migration/rollback, PostgreSQL/RLS/concurrency, TypeScript/build, finance API and browser acceptance were not run; owner-deferred.

## Gap/status
GAP-204 remains PARTIAL. Government issuer verification, official eTDS/FVU filing and statutory return acceptance remain outstanding. No count/status promotion.

## Next
P461 — reconcile approved TDS challan payments against imported bank statement lines.
