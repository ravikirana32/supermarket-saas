# P471 — RCM ITC eligibility from bank-matched assessment payments

Date: 2026-12-04  
Status: Source delivered; runtime validation pending  
Section: F  
Gap: GAP-203 (remains PARTIAL)

## Delivered
- Extended the GSTR-3B ITC utilization preview to include reverse-charge ITC only when the RCM assessment is applicable and eligible, the RCM payment request is approved and journal-posted, the allocation links to that exact assessment/component liability account, and the full external payment request is matched to a bank statement.
- Uses the original RCM journal's component liability-account mapping. Payment allocations are converted/recorded in tenant functional currency and capped against the invoice-FX-converted assessment component.
- Partial bank-matched payments contribute only the paid amount for the relevant component. Aggregate legacy RCM settlements without assessment linkage do not qualify for invoice-specific ITC.
- Current-period RCM liability is reduced by bank-matched payments; unpaid eligible RCM components remain excluded from ITC and are reported separately. RCM ITC paid in the current return period can be included even where the underlying assessment originated in an earlier period.
- GST component reconciliation now reports approved, bank-matched, assessment-linked and aggregate-only RCM payment evidence. GST preparation pack includes RCM payment requests and bank-match readiness counts.

## Validation
- Contract test authored: `backend/api/scripts/p471-rcm-itc-bank-match-contract.test.mjs`.
- Test execution, TypeScript/build, PostgreSQL/RLS, concurrent payment allocation, bank-statement reconciliation, FX fixtures, API and browser acceptance were not run; owner-deferred.

## Gap/status
GAP-203 remains PARTIAL. A bank statement match confirms the recorded external bank payment, not government challan/GSTN verification. The preview still depends on finance-reviewed RCM eligibility and user-entered opening credit balances; prior-period unpaid RCM liability must be supplied through opening liability evidence; GSTN validation, authentication and filing are not implemented. No gap-count/status promotion.
