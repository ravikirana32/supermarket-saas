# P600 — Customer exchange settlement evidence transparency

## Delivered
- Extended the shared customer exchange settlement-status projection used by authenticated and guest storefront routes.
- Includes payment provider reference, payment-link identity, payment confirmation timestamp and payment error.
- Includes refund provider reference, amount, confirmation timestamp, dispatch attempts, last error and last update.
- Includes tenant-correlated immutable payment and refund event timelines, without exposing payload hashes.
- Customer Mobile renders provider references, confirmation state, errors and event history.

## Validation
- Focused source contract authored, not executed.
- PostgreSQL/RLS, API, TypeScript/build, Expo/device and Razorpay sandbox acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
