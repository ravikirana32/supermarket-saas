# P299 — Razorpay Refund Dispatch and Reconciliation

## Source implementation
- Added direct Razorpay refund dispatch for eligible captured INR payments in the existing cancellation/return refund workflow.
- Uses a stable per-refund UUID as the `X-Refund-Idempotency` key and receipt, and includes tenant/store/refund/order correlation notes. Retries reuse the same key and identical request body.
- Verifies the original payment is captured/refundable and validates amount, currency, payment identity and provider response before storing the provider refund reference.
- Added signed `refund.processed` and `refund.failed` webhook handling. The API fetches the refund and original payment from Razorpay and verifies notes, payment ID, amount, currency and terminal status before changing local refund state.
- Added unknown-outcome reconciliation against the provider's payment-refund list. A retry is available only for `outcome_unknown`, after reconciliation finds no matching refund, and reuses the same idempotency key.
- Preserved the generic refund adapter and existing manual-review path. The Store Admin now has a provider refund queue with reconcile/retry actions; retry requires recent MFA.
- Existing partial-refund caps, cumulative order accounting, and loyalty/referral reversal hooks remain in the local refund confirmation lifecycle.

## Boundaries
- Direct Razorpay refunds are INR-only and apply to Standard Checkout payments. Marketplace Razorpay Route refunds remain handled by the marketplace seller allocation/reversal workflow.
- Chargeback/dispute ledger posting and evidence file retention remain P300 scope.
- Test/live credentials, webhook registration, refund sandbox tests, webhook replay/concurrency, migration/rollback, typecheck/build, automated tests and browser acceptance remain deferred to the user's local validation window.
