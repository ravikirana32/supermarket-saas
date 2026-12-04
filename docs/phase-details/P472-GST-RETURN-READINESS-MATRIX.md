# P472 — GSTR-1/GSTR-3B source readiness matrix

Date: 2026-12-04  
Status: Source delivered; runtime validation pending  
Section: F  
Gap: GAP-203 (remains PARTIAL)

## Delivered
- Fixed the missing `listSupplierInvoiceRcmPaymentRequests` import in the GST preparation pack and bounded RCM payment evidence to the requested reporting period.
- Added separate GSTR-1 and GSTR-3B readiness matrices with explicit blocker codes, warnings, source counts and a manual tax-advisor review status.
- GSTR-1 readiness detects unclassified outward HSN/SAC lines and pending output-side return adjustments.
- GSTR-3B readiness detects input-tax component exceptions, pending ITC reviews/reversals, approved reversals without journals, pending input-side adjustments, unreviewed RCM lines, applicable RCM lines without assessments and RCM assessments without journals.
- Reports approved RCM payments awaiting bank match and bank-matched aggregate payments without invoice assessment linkage as warnings.
- Electronic submission remains explicitly `not_configured`; the pack does not claim GSTN validation, filing readiness or statutory acceptance.

## Validation
- Contract test authored: `backend/api/scripts/p472-gst-return-readiness-contract.test.mjs`.
- Test execution, TypeScript/build, API, PostgreSQL/RLS, data fixtures and browser acceptance were not run; owner-deferred.

## Gap/status
GAP-203 remains PARTIAL. The matrix is a source-evidence completeness check, not statutory tax validation. GSTN/GSP adapter, credentials, challan/CIN verification, return submission and confirmed portal acceptance remain outstanding. No gap-count/status promotion.
