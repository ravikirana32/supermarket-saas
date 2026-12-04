# P461 — Supplier TDS bank reconciliation

Date: 2026-12-04  
Status: Source delivered; migration/runtime validation pending  
Section: F  
Gap: GAP-204 (remains PARTIAL)

## Delivered
- Extended bank statement auto-match candidates to include approved supplier TDS payment requests with posted journals.
- Automatic matching checks exact tenant bank account and amount, a bounded date window, and can prefer exact challan-reference matches.
- Manual matching supports supplier TDS payment source type and revalidates approved status, journal existence, bank account, amount and date.
- Added source-type constraint migration and focused source contract.

## Important limitation
Bank statement reconciliation verifies that an internally approved TDS payment record matches an imported bank statement line. It does not verify the challan/CIN with the Income Tax Department, validate the statutory return or file eTDS/FVU.

## Validation
- Focused source contract authored: `backend/api/scripts/p461-tds-payment-bank-reconciliation-contract.test.mjs`.
- Contract execution, migration/rollback, PostgreSQL/RLS/concurrency, TypeScript/build, API and browser acceptance were not run; owner-deferred.

## Gap/status
GAP-204 remains PARTIAL. Government issuer verification, official eTDS/FVU filing and statutory return acceptance remain outstanding. No count/status promotion.

## Next
P462 — continue TDS compliance return preparation and payment evidence reconciliation.
