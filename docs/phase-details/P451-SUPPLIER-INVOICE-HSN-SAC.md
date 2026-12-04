# P451 — Supplier invoice HSN/SAC classification and purchase summary

Date: 2026-12-04  
Status: Source delivered; migration/runtime validation pending  
Section: F  
Gap: GAP-203 (remains PARTIAL)

## Delivered
- Added optional format-validated HSN/SAC code to supplier invoice lines and supplier invoice creation API.
- Store Admin supplier invoice entry supports an optional code per line and explains that missing codes remain unclassified.
- GST purchase register export now includes the supplier invoice line HSN/SAC code.
- Added a tenant-scoped date-bounded supplier purchase HSN/SAC summary with line count, taxable base, tax components and unclassified tax difference.
- Exposed the purchase summary in Store Admin; it is explicitly not an ITC eligibility decision or statutory return.
- Added migration `202612040040-supplier-invoice-hsn-sac.sql` and focused source contract.

## Validation
- Focused source contract authored: `backend/api/scripts/p451-supplier-invoice-hsn-sac-contract.test.mjs`.
- Contract execution, migration/rollback, TypeScript/build, PostgreSQL/RLS, finance API and browser acceptance were not run; owner-deferred.

## Gap/status
GAP-203 remains PARTIAL. HSN/SAC codes supplied on invoices require verification; historical supplier invoices remain unclassified; ITC eligibility, statutory adjustments, reverse charge, certified return formats and official filing remain outstanding. No count/status promotion.

## Next
P452 — continue GST input/output reconciliation and statutory return preparation coverage.
