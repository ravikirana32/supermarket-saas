# P585 — Finance-governed exchange settlement remediation

## Delivered
- Exchange lifecycle reconciliation now includes the original order and store IDs needed to correlate finance actions to the exchange quote.
- Added finance-only payment reconciliation for customer-due exchanges, delegating to the existing Razorpay payment-link lookup/status reconciliation and capture confirmation path.
- Added finance-only dispatch/reconciliation for customer-refund exchanges, delegating to the existing guarded refund service which reconciles submitted/unknown attempts before dispatching a new provider refund.
- Both endpoints require finance journal-manage permission and recent MFA.
- Store Admin Accounting workbench exposes the appropriate action only for eligible settlement states. Refund action displays an explicit confirmation because it may initiate a provider refund when no prior attempt exists.
- Existing provider operation audit governance, identity/amount checks and idempotency remain delegated to the provider service.

## Validation
- Focused source contract authored, not executed.
- PostgreSQL/RLS, TypeScript/build, finance permission/MFA, Razorpay sandbox and browser acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
