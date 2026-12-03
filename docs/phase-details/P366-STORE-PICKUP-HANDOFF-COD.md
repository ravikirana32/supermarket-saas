# P366 — Store pickup hand-off and COD receipt settlement

## Delivered
- Parent pickup legs are mirrored into a tenant-scoped commerce pickup queue with RLS and immutable store event evidence.
- Store Admin can list pickup legs for its resolved store, mark orders ready for pickup and confirm collection.
- Collection requires the customer's HMAC-derived pickup code. COD legs require the exact amount due and a receipt reference.
- COD collection confirms the child order payment through the existing idempotent order-payment state machine before marking the pickup leg collected.
- Parent pickup leg/run statuses and append-only parent events are synchronized after store-side transitions.
- Store Admin delivery dispatch view now includes a Marketplace pickup queue with ready and collect actions.

## Boundaries
- Customer mobile pickup plan creation/QR presentation and store pickup availability/route optimization remain.
- Local migration/RLS, provider/COD payment state, MFA, browser/device, build/typecheck/tests and concurrency validation remain owner-deferred.
