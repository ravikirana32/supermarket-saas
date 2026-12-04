# P535 — Razorpay refund execution for exchange customer-refund settlements

## Delivered
- Added a durable exchange-specific refund intent for `customer_refund` settlement differences.
- Refund dispatch requires an inspected exchange, refund-due state, original confirmed Razorpay payment reference and supported INR amount.
- Cumulative commerce and exchange refunds are checked against the original payment amount before creating an intent.
- Uses the existing Razorpay refund adapter with P212-governed provider operations and stable refund ID idempotency.
- Unknown/submitted outcomes reconcile against provider refund records before any repeat dispatch.
- Signed Razorpay refund webhooks now resolve exchange refund intents before falling back to ordinary commerce refunds.
- Confirmed provider refunds settle the exchange; failed refunds move to manual review.

## Validation
- Focused source contract authored, not executed.
- Razorpay sandbox, refund webhook replay, P212 runtime audit, PostgreSQL/RLS, build and finance acceptance remain owner-deferred.
- Guest exchange refund handling and replacement fulfilment remain open. GAP-211 remains PARTIAL.
