# P603 — Exchange settlement customer evidence projection completion

## Delivered
- Completed the shared customer exchange settlement-status SQL projection consumed by authenticated commerce and guest storefront routes.
- Returns payment provider reference, payment-link identity, confirmation timestamp and last error.
- Returns refund provider reference, dispatch attempts, last error, last update and confirmation timestamps.
- Returns tenant-correlated immutable payment and refund event timelines with event type, provider reference and occurrence timestamp.
- Customer Mobile renders provider references, confirmation state, errors and event history.

## Validation
- Focused source contract authored, not executed.
- PostgreSQL/RLS, API, TypeScript/build, Expo/device and Razorpay sandbox acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
