# P448 — HSN/SAC transaction classification coverage

Date: 2026-12-04  
Status: Source delivered; runtime validation pending  
Section: F  
Gap: GAP-203 (remains PARTIAL)

## Delivered
- Added tenant/date/store-scoped coverage reporting across POS and completed paid/refunded ecommerce sale lines.
- Reports total, classified and unclassified line counts, coverage basis points, total taxable value and unclassified taxable value by source.
- Exposed the coverage report in Store Admin alongside the outward GST rate-wise summary and input-tax exception report.
- Explicitly distinguishes presence of a stored HSN/SAC snapshot from validation of the code or statutory HSN summary eligibility.

## Validation
- Focused source contract authored: `backend/api/scripts/p448-gst-hsn-coverage-contract.test.mjs`.
- Contract execution, TypeScript/build, PostgreSQL/RLS, API and browser acceptance were not run; owner-deferred.

## Gap/status
GAP-203 remains PARTIAL. Existing historical transactions may have null classification; code validity, statutory HSN summary rules/thresholds, credit/debit note adjustments, reverse-charge reporting and official filing remain outstanding. No count/status promotion.

## Next
P449 — continue GST reconciliation and classification backfill governance.
