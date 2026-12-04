# P467 — GST reconciliation of posted ITC reversal journals

Date: 2026-12-04  
Status: Source delivered; runtime validation pending  
Section: F  
Gap: GAP-203 (remains PARTIAL)

## Delivered
- Supplier ITC reversal request listing now includes invoice date and the linked posting journal/date/currency/offset-account metadata.
- GST component reconciliation distinguishes posted reversal journals, approved-but-unposted requests, pending requests and rejected requests.
- Posted journal totals are reported in the tenant functional currency and grouped by offset account; journal references are included for audit review.
- Period assignment uses posting date for posted reversals and invoice date for unposted requests, avoiding the prior created-at-only filter.
- GST return preparation pack now includes the same posted/unposted/pending reversal accounting summary and row counts.
- Store Admin clarifies that posted reversal accounting is not the same as statutory ITC set-off or final tax payable.

## Validation
- Contract test authored: `backend/api/scripts/p467-gst-itc-reversal-reconciliation-contract.test.mjs`.
- Test execution, TypeScript/build, API, PostgreSQL/RLS, FX and browser acceptance were not run; owner-deferred.

## Gap/status
GAP-203 remains PARTIAL. This improves internal accounting and preparation evidence; it does not determine statutory set-off order, legal ITC eligibility, all return amendments/adjustments, GSTN validation or filing. No gap-count/status promotion.

## Next
P468 — continue statutory GST adjustment and reconciliation coverage without asserting GSTN acceptance absent a real provider response.
