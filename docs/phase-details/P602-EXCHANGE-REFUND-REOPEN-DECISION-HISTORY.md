# P602 — Exchange refund reopen decision history

## Delivered
- Added a tenant-scoped, quote-correlated latest-ten history query for exchange refund reopen requests and reviewer decisions.
- Returns request ID, requester, request note/time, prior dispatch-attempt count, decision, reviewer, reviewer note and decision time.
- Added finance-permission-gated read-only API.
- Store Admin provides a per-quote history action and displays pending, approved and rejected request records.
- The history endpoint does not mutate refund or settlement state.

## Validation
- Focused source regression contract authored, not executed.
- PostgreSQL/RLS/query plan, API, TypeScript/build, browser, finance and Razorpay sandbox acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
