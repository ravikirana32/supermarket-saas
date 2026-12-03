# P299 — Razorpay Refund Operations Runbook

## Environment
Set:
- `RAZORPAY_REFUNDS_ENABLED=true`
- Existing `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`
- `RAZORPAY_REFUND_WEBHOOK_SECRET` (separate from Payment Links and marketplace Route webhook secrets)

Never expose the key secret or webhook secret to the browser.

## Razorpay Dashboard
Register webhook:
`https://<api-host>/api/commerce/razorpay/refunds/webhook`

Subscribe to:
- `refund.processed`
- `refund.failed`

Configure the endpoint secret to match `RAZORPAY_REFUND_WEBHOOK_SECRET`. Keep Payment Links and marketplace Route webhook endpoints/secrets separate.

## Refund workflow
1. Store Admin approves an eligible cancellation/return. The existing refund workflow reserves the refundable amount and creates a local refund intent.
2. For Razorpay Standard Checkout, the API verifies the original captured INR payment and dispatches the refund with a stable local refund UUID as `X-Refund-Idempotency` and receipt.
3. A provider-accepted pending refund remains submitted until `refund.processed` or `refund.failed` is received.
4. Webhooks are verified using the raw-body signature. The API fetches the refund and original payment from Razorpay, checks the provider refund ID, payment ID, tenant/store/refund notes, amount, currency and status, then confirms the local refund.
5. If dispatch outcome is unknown, use Store Admin → Provider refunds → Reconcile. Only if the provider list has no matching refund does the Retry action re-submit with the same idempotency key and identical body. Retry requires recent MFA.
6. Rejected or conflicting provider outcomes remain in manual review; do not issue a second manual refund until the provider outcome is established.

## Accounting and safeguards
- Refund amounts remain capped by the existing cumulative order/refund allocation rules.
- Confirmed partial refunds use the existing cumulative loyalty/referral reversal logic.
- Marketplace Razorpay Route refunds are not dispatched through this Standard Checkout endpoint; use the marketplace seller-transfer reversal workflow.
- Chargeback/dispute ledger posting is not part of P299.

## Deferred acceptance
The user will execute test-mode full/partial refund, insufficient balance, provider failure, unknown POST outcome, webhook replay, reconciliation, same-idempotency retry, MFA, migration/rollback, typecheck/build, automated tests and browser acceptance locally.
