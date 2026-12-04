# P593 — Exchange refund attempt freshness diagnostics

## Delivered
- Exchange lifecycle reconciliation flags refund records in pending_dispatch, submitted or outcome_unknown status when not updated for more than 15 minutes.
- Returns stale refund attempt count, last update timestamp and confirmation timestamp.
- Store Admin displays these fields with refund status, provider reference, dispatch attempts and last error.
- Diagnostics are read-only and do not dispatch or retry provider refunds.

## Validation
- Focused source contract authored, not executed.
- PostgreSQL/query-plan, TypeScript/build, browser, finance and Razorpay sandbox acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
