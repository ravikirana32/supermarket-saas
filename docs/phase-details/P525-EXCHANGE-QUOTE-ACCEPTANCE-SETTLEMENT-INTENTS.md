# P525 — Ecommerce exchange quote acceptance and settlement intents

## Delivered
- Added order-customer-scoped quote acceptance with row locking and order/quote ownership checks.
- Acceptance rejects stale order/payment state and marks expired quotes with an append-only event.
- Accepted quotes create one durable settlement intent: `settled` for even exchanges, `payment_due` when replacement value is higher, and `refund_due` when returned value is higher.
- Settlement amount, currency, type, quote identity and idempotency key are immutable; status/provider reconciliation fields can evolve in later phases.
- Added append-only settlement event history and tenant RLS.
- Acceptance is idempotent: replay returns the existing settlement intent rather than creating a second one.
- Legacy accepted quotes are backfilled with deterministic settlement intents; customer storefront displays the intent state and amount.
- Accepted quotes can only be cancelled while settlement remains due and has not started; even/settled or in-progress settlements cannot be reversed through quote cancellation. Existing inspection-started cancellation guard is preserved.

## Validation
- Focused source contract authored, not executed.
- Migration/rollback, PostgreSQL/RLS/concurrency, API/build/browser and payment provider acceptance remain owner-deferred.
- This phase creates settlement intents only. Payment collection/refund provider calls, replacement inventory reservation and replacement order fulfilment remain P526+ work. GAP-211 remains PARTIAL.
