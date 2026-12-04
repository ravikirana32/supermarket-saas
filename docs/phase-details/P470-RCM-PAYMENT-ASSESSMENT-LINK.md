# P470 — RCM payment allocation to invoice assessment and bank evidence

Date: 2026-12-04  
Status: Source delivered; migration/runtime validation pending  
Section: F  
Gap: GAP-203 (remains PARTIAL)

## Delivered
- Extended RCM payment allocations with an optional supplier RCM assessment ID. Existing aggregate liability-account allocations remain compatible but are explicitly not invoice-specific ITC evidence.
- Assessment-linked allocations must reference a tenant-owned RCM assessment, an applicable RCM review and the liability account code recorded in the original RCM journal event for the exact tax component.
- Allocations are converted to functional currency using the invoice FX snapshot and cumulatively capped against the assessed component. Multiple assessments may be settled against the same liability account in one payment request; aggregate account totals remain capped against outstanding RCM liability.
- RCM payment request listing now exposes assessment IDs and whether the external payment has a matching bank statement reconciliation record. Store Admin prompts for assessment linkage and displays bank-match status.
- Corrected the RCM payment service and route digit-only amount validation to avoid the prior double-escaped regex defect.

## Validation
- Contract test authored: `backend/api/scripts/p470-rcm-payment-assessment-link-contract.test.mjs`.
- Test execution, migration/rollback, PostgreSQL/RLS, concurrent allocations, bank-statement match, TypeScript/build, API and browser acceptance were not run; owner-deferred.

## Gap/status
GAP-203 remains PARTIAL. Bank reconciliation proves the recorded external payment against a bank statement; it does not independently verify a government challan/GSTN record. P471 will consume only assessment-linked, approved and bank-matched payments for RCM ITC preview. No GSTN filing is claimed.
