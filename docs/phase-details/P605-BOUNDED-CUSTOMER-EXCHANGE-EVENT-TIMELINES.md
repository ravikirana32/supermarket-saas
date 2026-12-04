# P605 — Bounded customer exchange event timelines

## Delivered
- Bounded payment and refund event arrays in the shared authenticated/guest settlement-status projection to the latest 20 events, ordered newest first.
- Retained total payment/refund event counts separately from the bounded arrays.
- Customer Mobile displays the number of returned events versus total events, making truncation explicit.
- This prevents unbounded event-history response growth without deleting or modifying immutable source events.

## Validation
- Focused source contract authored, not executed.
- PostgreSQL/RLS/query-plan, API/build, Expo/device and Razorpay sandbox acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
