# P446 — Supplier input GST component exception review

Date: 2026-12-04  
Status: Source delivered; runtime validation pending  
Section: F  
Gap: GAP-203 (remains PARTIAL)

## Delivered
- Added a tenant-scoped, date-bounded report identifying posted supplier invoice lines where recorded input tax differs from the sum of CGST, SGST, IGST and cess components.
- Returns supplier/invoice/line context, source tax components and the signed unclassified difference, with a 5,000-row bound.
- Exposed the report through the finance journal-read API and Store Admin accounting workspace.
- Clearly limits the report to source tax-component reconciliation; it does not determine input tax credit eligibility or statutory return treatment.

## Validation
- Focused source contract authored: `backend/api/scripts/p446-gst-input-tax-exception-contract.test.mjs`.
- Contract execution, TypeScript/build, PostgreSQL/RLS, API and browser acceptance were not run; owner-deferred.

## Gap/status
GAP-203 remains PARTIAL. HSN/SAC classification, statutory return adjustments/reconciliation, reverse-charge treatment and official filing remain outstanding. No global count/status promotion.

## Next
P447 — continue GST classification and reconciliation source coverage without representing management reports as statutory filing.
