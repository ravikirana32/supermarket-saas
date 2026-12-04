# P596 — Finance-reviewed exchange refund recovery

## Delivered
- Added an explicit manual-review reopen operation for exchange refunds.
- Requires a non-empty finance review note of at least eight characters.
- Only accepts a refund and settlement both in manual_review.
- Records an append-only tenant-scoped review event with actor, reason and prior dispatch-attempt count.
- Resets retry count and returns the refund to outcome_unknown, with settlement status refund_pending. The next action reconciles provider state before any new dispatch.
- Added a finance route protected by finance journal-management permission and recent MFA, plus a Store Admin action.
- Added missing finance service wrappers required by existing exchange finance routes.
- Fixed malformed quoting in the dispatch-attempt SELECT introduced in P595.

## Validation
- Focused source contract authored, not executed.
- PostgreSQL/RLS, TypeScript/build, browser, finance workflow and Razorpay sandbox acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
