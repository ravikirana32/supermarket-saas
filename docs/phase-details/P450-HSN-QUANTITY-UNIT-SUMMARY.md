# P450 — HSN/SAC quantity and unit-wise outward GST summary

Date: 2026-12-04  
Status: Source delivered; runtime validation pending  
Section: F  
Gap: GAP-203 (remains PARTIAL)

## Delivered
- Extended the outward POS/ecommerce GST summary to aggregate sale quantity and catalogue unit-of-measure code alongside HSN/SAC, source channel, CGST/SGST/IGST/cess rates, taxable base and tax amounts.
- Grouping now separates HSN/SAC, unit and tax-rate components so mixed units/rates are not collapsed into one quantity bucket.
- Store Admin wording now describes the report as HSN/SAC plus unit quantity management preparation, not a complete GSTR-1/3B return.

## Validation
- Focused source contract authored: `backend/api/scripts/p450-gst-hsn-quantity-summary-contract.test.mjs`.
- Contract execution, TypeScript/build, PostgreSQL/RLS, API and browser acceptance were not run; owner-deferred.

## Gap/status
GAP-203 remains PARTIAL. This is a management summary, not the certified statutory UQC mapping/HSN summary format. Code verification, credit/debit note and return adjustments, reverse charge and official filing remain outstanding. No count/status promotion.

## Next
P451 — continue GST return data completeness and reconciliation.
