# P533 — Razorpay collection for exchange customer-due settlements

## Delivered
- Added customer-authenticated creation of Razorpay payment links for exchange settlements classified as `customer_due`.
- Session creation checks the exact order/quote/customer identity, INR currency, positive minimum amount and eligible settlement state.
- Durable payment attempts retain provider link ID, checkout URL, amount, currency, attempt number and idempotency identity.
- Existing signed Razorpay payment-link return and webhook verification are reused. Confirmed events must match settlement, quote, link ID, amount and currency.
- Append-only provider event evidence prevents duplicate callbacks and rejects provider-event payload collisions.
- Unknown/requesting attempts are blocked from blind new-link creation; reconciliation is required before another attempt.

## Validation
- Focused source contract authored, not executed.
- Migration/rollback, Razorpay sandbox, webhook replay, PostgreSQL/RLS, build and browser acceptance remain owner-deferred.
- Authenticated customer payment collection is implemented; guest collection, customer refund execution and replacement fulfilment remain open. GAP-211 remains PARTIAL.
