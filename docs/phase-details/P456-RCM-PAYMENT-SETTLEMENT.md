# P456 — RCM government payment settlement tracking

Date: 2026-12-04  
Status: Source delivered; migration/runtime validation pending  
Section: F  
Gap: GAP-203 (remains PARTIAL)

## Delivered
- Added finance payment requests for already-completed external RCM tax payments, with challan reference, payment reference/date, bank asset account and component liability allocations.
- Validates active tenant liability/bank accounts, positive allocation amounts and current outstanding RCM liability balances.
- Requires independent recent-MFA finance approval; requester cannot approve their own request.
- Approval rechecks outstanding balances to prevent overpayment, creates and posts a balanced liability-debit/bank-credit journal in the same tenant transaction, and links the journal to the payment request.
- Payment allocations and events are immutable/append-only; request scope is immutable with one-way pending-to-approved/rejected transition and forced tenant RLS.
- Store Admin exposes request, approve/reject, allocation and journal status views.

## Important limitation
This records evidence for a payment already made outside the application. It does not initiate a bank transfer, verify GSTN challan/CIN with a government provider or file a return. Bank proof and statutory remittance must be independently verified by finance.

## Validation
- Focused source contract authored: `backend/api/scripts/p456-supplier-invoice-rcm-payment-contract.test.mjs`.
- Contract execution, migration/rollback, PostgreSQL/RLS/concurrency, TypeScript/build, API and browser acceptance were not run; owner-deferred.

## Gap/status
GAP-203 remains PARTIAL. Government payment-provider verification, statutory return disclosure/filing, code/rate validation and tax-owner acceptance remain outstanding. No count/status promotion.

## Next
P457 — continue GST return reconciliation and payment evidence integration.
