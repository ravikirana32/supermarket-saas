# P523 — Ecommerce exchange quote acceptance and customer journey

## Delivered
- Added customer-owned quote listing, acceptance and cancellation for ecommerce exchanges.
- Acceptance is limited to the owning customer/order, completed paid orders and unexpired quotes; expiry is persisted with an event.
- Cancellation releases return-line reservations for quoted/accepted quotes and is recorded in immutable quote events.
- Added guest-session scoped quote creation/list/accept/cancel endpoints bound to the guest session store.
- Added storefront exchange selection for return quantities and replacement variants, price-difference review, and accept/cancel controls.
- Fixed P522 cumulative previous-return/exchange quantity calculation to use numeric milli-unit addition rather than string concatenation.

## Validation
- Focused source contract authored, not executed.
- Migration/RLS, PostgreSQL concurrency, API/build/browser and payment/refund/stock fulfilment acceptance remain owner-deferred.
- GAP-211 remains PARTIAL; customer quote acceptance is delivered, but payment collection/refund and replacement fulfilment remain next.
