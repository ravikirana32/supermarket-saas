# P579 — Durable customer return and cancellation request idempotency

## Delivered
- Customer Mobile now persists cancellation/return request idempotency before network submission.
- The request fingerprint includes tenant, store, order, guest/authenticated mode, reason and selected return line IDs/quantities.
- An unchanged request retry reuses the same key after timeout or ambiguous network failure.
- Full request body is persisted before authenticated or guest submission.
- Successful submission clears only the scoped order/customer-mode request record; failed submissions retain it for safe retry.

## Validation
- Focused source contract authored, not executed.
- Expo/React Native build, SecureStore device lifecycle, authenticated/guest API and concurrent duplicate-request acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
