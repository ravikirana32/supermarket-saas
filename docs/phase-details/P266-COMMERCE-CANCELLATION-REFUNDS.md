# P266 — Commerce Cancellation, Returns and Refund Operations

## Delivered
- Added customer-scoped, store-scoped cancellation and return request workflow with required reason, idempotency key and request fingerprint.
- Supports authenticated and verified guest customers. Completed orders create return requests; eligible pre-fulfilment orders create cancellation requests.
- Store managers can list, approve or reject requests with an audit note. Requests for orders already out for delivery are not silently cancelled.
- Approving an eligible unpaid cancellation releases stock reservations, cancels delivery and closes the pending payment attempt.
- Approving a paid online cancellation/return creates a full-refund record and dispatches through the existing provider-neutral refund adapter with a deterministic idempotency key. Provider dispatch accepted/unknown/rejected states are recorded; accepted does not mean refunded.
- A signed provider refund callback validates tenant, provider, amount, currency and unique provider event before marking payment/order refunded.
- Paid COD orders and unavailable/rejected provider refund attempts enter manual review. A store manager can record cash/bank refund evidence only with recent MFA and exact amount confirmation.
- Added customer storefront and Expo cancellation/return request actions and a superadmin/store operations review panel.
- Added migration/rollback, contract tests, CI wiring and phase documentation.

## Important financial boundaries
- Only full-order refunds are supported in this phase. Partial refunds, line-level returns/restocking, exchange workflows, chargeback/dispute linkage and automated reconciliation are follow-ups.
- Provider 2xx dispatch is not refund settlement. The order payment status remains paid until a signed refund callback confirms the exact amount/currency.
- Unknown provider outcomes are not safe for manual duplicate refund; they remain in review until reconciled.
- Manual refund confirmation is an operator attestation with recent MFA and transaction reference; it is not independently verified against a bank.
- Provider credentials/configuration, PostgreSQL/RLS, signed callback, UI and runtime tests are not executed here.

## Configuration
REFUND_PROVIDER_ADAPTERS_JSON uses the existing refund adapter format. Configure only exact HTTPS provider endpoints and bearer credentials in the deployment secret store. Do not place credentials in source control.
