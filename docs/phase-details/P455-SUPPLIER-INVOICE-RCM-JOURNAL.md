# P455 — Supplier invoice RCM journal posting

Date: 2026-12-04  
Status: Source delivered; migration/runtime validation pending  
Section: F  
Gap: GAP-203 (remains PARTIAL)

## Delivered
- Added an idempotent RCM journal posting operation that requires a prior independent applicability review and immutable tax assessment.
- Posting actor must differ from invoice creator, applicability reviewer and assessment creator.
- Finance supplies separate liability and offset account codes for each non-zero CGST/SGST/IGST/cess component.
- The service validates active tenant accounts: liability accounts must be liability type; eligible ITC offsets must be asset type; ineligible ITC offsets must be expense type. Identical debit/credit accounts are rejected.
- Uses the supplier invoice's stored exchange-rate snapshot to convert component amounts to tenant functional currency, then creates and posts a balanced journal inside the same tenant transaction.
- Adds unique assessment posting, append-only posting event evidence and forced tenant RLS.
- Store Admin exposes the post action after assessment and shows the journal number/status.

## Validation
- Focused source contract authored: `backend/api/scripts/p455-supplier-invoice-rcm-journal-contract.test.mjs`.
- Contract execution, migration/rollback, PostgreSQL/RLS/concurrency, FX/accounting integration, TypeScript/build, API and browser acceptance were not run; owner-deferred.

## Gap/status
GAP-203 remains PARTIAL. The operation posts an internal RCM accrual journal from finance-entered assessed amounts; it does not verify statutory rates, remit tax to government, determine legal ITC eligibility, prepare complete returns or file with GSTN. Tax/account mapping and legal acceptance remain finance-owner responsibilities. No count/status promotion.

## Next
P456 — continue RCM payment/settlement tracking and GST return reconciliation.
