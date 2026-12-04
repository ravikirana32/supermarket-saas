# P522 — Ecommerce exchange quote and price-difference model

## Delivered
- Added tenant-scoped ecommerce exchange quote records with idempotency, 15-minute expiry, immutable quote snapshot and append-only quote events.
- Added normalized return and replacement quote-line records with tenant RLS and immutable triggers.
- Customer exchange quote API validates completed paid order ownership, return line scope and active replacement variant pricing.
- Return value uses original order-line total and cumulative BigInt quantity allocation. Replacement value uses the existing server-side ecommerce price/tax quote engine and store GST jurisdiction.
- Quote records the exact returned value, replacement value, signed difference and settlement type (even, customer due, customer refund).
- Return and exchange quote paths share advisory locks and reservation checks to prevent simultaneous return/exchange of the same line. Active quote reservations reduce customer-visible returnable quantity.
- Quote snapshot includes replacement price/tax data and expires after 15 minutes.

## Validation
- Focused source contract authored, not executed.
- Migration/rollback, PostgreSQL/RLS/concurrency, pricing API, TypeScript/build and browser acceptance remain owner-deferred.
- This phase quotes the difference only; payment collection/refund, inspection completion, replacement stock reservation and replacement order fulfilment remain P523+ work. GAP-211 remains PARTIAL.
