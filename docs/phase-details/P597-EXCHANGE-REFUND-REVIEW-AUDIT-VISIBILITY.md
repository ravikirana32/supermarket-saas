# P597 — Exchange refund review audit visibility

## Delivered
- Added a tenant-correlated lateral aggregate of immutable exchange refund review events to finance lifecycle reconciliation.
- Returns review count, latest review note, actor, timestamp and prior dispatch-attempt count.
- Store Admin displays the review history summary alongside refund status, retry schedule and provider evidence.
- This is read-only and does not change refund state or trigger provider calls.

## Validation
- Focused source contract authored, not executed.
- PostgreSQL/RLS/query-plan, TypeScript/build, browser, finance and Razorpay acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
