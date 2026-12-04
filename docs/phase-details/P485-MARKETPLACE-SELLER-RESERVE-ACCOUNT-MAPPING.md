# P485 — Marketplace seller reserve journal visibility and tenant correlation

Date: 2026-12-04  
Status: Source delivered; runtime/accounting acceptance pending  
Section: F  
Gap: GAP-182 (remains PARTIAL)

## Delivered
- Bound Superadmin reserve hold/release journal references to the same tenant as the reserve, preventing a source-ID match from exposing an unrelated tenant's journal reference.
- Bound the accounting-exception count and detail query to both reserve ID and tenant ID.
- Added a bounded latest-100 accounting exception detail collection to the authorized platform seller-reserve response, including exception code, detail, order/store context and reserve amounts.
- Preserved the dedicated `1020-MARKETPLACE-SELLER-CASH-CLEARING` account introduced by P484; marketplace seller funds remain separated from SaaS subscription payment clearing.
- Added a focused source contract for dedicated account preservation, tenant-bound joins and bounded exception visibility.

## Validation
- Contract authored: `backend/api/scripts/p485-marketplace-seller-reserve-account-mapping-contract.test.mjs`.
- Test execution, PostgreSQL/RLS, query-plan/performance, TypeScript/build and Superadmin acceptance were not run; owner-deferred.
- No provider transfer or external finance action was performed.

## Gap/status
GAP-182 remains PARTIAL for finance sign-off, Razorpay provider sandbox acceptance and runtime accounting validation. No global gap count or status promotion is made.

## Next
P486 — continue seller reserve accounting exception lifecycle and reconciliation evidence, preserving tenant isolation and existing partial-release/provider safeguards.
