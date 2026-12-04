# P452 — Supplier invoice reverse-charge classification

Date: 2026-12-04  
Status: Source delivered; migration/runtime validation pending  
Section: F  
Gap: GAP-203 (remains PARTIAL)

## Delivered
- Added a non-null, default-false reverse-charge indicator to supplier invoice lines.
- Supplier invoice creation API accepts an optional per-line `reverseCharge` boolean; existing invoices default to false.
- Store Admin invoice JSON workbench exposes the flag and explains that it must reflect the supplier document.
- GST purchase register export includes the indicator.
- Supplier input HSN/SAC summary now groups separately by reverse-charge classification, preserving tax component totals and unclassified differences.
- Added migration `202612040041-supplier-invoice-reverse-charge-classification.sql` and focused source contract.

## Validation
- Focused source contract authored: `backend/api/scripts/p452-supplier-invoice-reverse-charge-contract.test.mjs`.
- Contract execution, migration/rollback, TypeScript/build, PostgreSQL/RLS, finance API and browser acceptance were not run; owner-deferred.

## Gap/status
GAP-203 remains PARTIAL. This captures supplier-document classification only; it does not calculate statutory reverse-charge liability, determine ITC eligibility, create corresponding RCM journals/returns or submit official returns. No count/status promotion.

## Next
P453 — continue reverse-charge accounting controls and GST return preparation.
