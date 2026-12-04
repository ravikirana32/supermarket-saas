# P464 — Supplier invoice ITC eligibility review

Date: 2026-12-04  
Status: Source delivered; migration/runtime validation pending  
Section: F  
Gap: GAP-203 (remains PARTIAL)

## Delivered
- Added tenant-scoped ITC review queue for supplier invoice lines with input tax.
- Finance reviewer records eligible, ineligible or blocked decision with evidence reference and note; invoice creator cannot review own line.
- Reverse-charge lines cannot be marked ITC-eligible unless the independent RCM applicability review is applicable and the RCM assessment records eligible ITC treatment.
- Review records are immutable, events append-only and tables forced-RLS.
- Store Admin exposes the review workbench.
- Supplier purchase HSN/SAC summaries now group by ITC treatment, and GST component reconciliation/preparation pack include ITC classification evidence and totals.

## Important limitation
This records an internal finance decision and evidence; it does not certify legal ITC eligibility, apply statutory restrictions/set-off, validate supplier GST returns or submit a GSTN return. Tax-owner review remains required.

## Validation
- Focused source contract authored: `backend/api/scripts/p464-supplier-invoice-itc-review-contract.test.mjs`.
- Contract execution, migration/rollback, PostgreSQL/RLS/concurrency, TypeScript/build, API and browser acceptance were not run; owner-deferred.

## Gap/status
GAP-203 remains PARTIAL. Full statutory ITC rules/blocked-credit catalogue, amendments/reversals, GSTN verification/submission and tax-owner acceptance remain outstanding. No count/status promotion.

## Next
P465 — continue GST ITC accounting and reversal/adjustment workflows.
