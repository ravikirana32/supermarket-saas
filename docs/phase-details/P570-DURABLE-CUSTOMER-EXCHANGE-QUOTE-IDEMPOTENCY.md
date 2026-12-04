# P570 — Durable customer exchange quote idempotency

## Delivered
- Customer Mobile now persists the exchange quote request key before submitting the request.
- The saved key is reused when the same unchanged draft is retried after a timeout, connection interruption or ambiguous response.
- The draft fingerprint includes tenant, store, order, authenticated/guest mode, reason, all return lines/quantities and replacement lines/quantities.
- A changed draft receives a fresh key; the stored key is cleared only after a successful server response.
- Both authenticated and guest quote requests use the same durable retry behavior.

## Validation
- Focused source contract authored, not executed.
- Expo/React Native TypeScript build, SecureStore device behavior, authenticated/guest API and mobile network-interruption acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
