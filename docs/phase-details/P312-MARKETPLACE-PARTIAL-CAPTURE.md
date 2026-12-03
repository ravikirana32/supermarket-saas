# P312 — Marketplace partial capture and child allocation convergence

## Scope
- Permit multiple sequential Razorpay payment attempts per marketplace parent order while retaining globally unique idempotency keys and a unique attempt sequence.
- Accept an optional requested amount in minor units; default to the remaining parent balance and reject zero, malformed or over-balance amounts.
- Allocate each payment amount deterministically across each child's remaining settlement balance using integer arithmetic and largest-remainder distribution. Apply the configured seller commission to each partial allocation.
- Persist cumulative captured amounts at parent and child levels. Capture webhooks are correlated to the exact provider order/attempt and checked against the attempt amount, currency and remaining parent/child limits.
- Allow later captures after earlier attempts have succeeded, while preventing aggregate over-capture. Keep parent status partially_paid until the total has been captured; only confirm child commerce orders when the parent is fully paid.
- Keep each attempt's Razorpay Route transfer reconciliation isolated to its own allocation snapshot.

## Acceptance and deferred validation
- Added a source contract probe, migration and rollback.
- User-run typecheck/build, automated test execution, migration/rollback, PostgreSQL/RLS/concurrency, Razorpay Route sandbox, transfer settlement and browser acceptance remain deferred. This phase is not provider-certified.
