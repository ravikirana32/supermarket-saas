# P499 — Provider evidence submission retry governance

## Delivered
- Added durable next-attempt, last-attempt and dead-letter timestamps for provider evidence submissions.
- Definitive provider rejection moves to failed with capped exponential backoff; the tenth attempt dead-letters the record.
- Retry claim requires the failed state, attempt count below ten and next-attempt time due; concurrent/early retries fail closed.
- Evidence preparation failures before provider dispatch remain immediately retryable because no provider-side effect occurred.
- Ambiguous and in-progress provider outcomes remain reconciliation-only; they are not scheduled for blind resubmission.
- Submission listing and RefundDisputes UI expose the next permitted retry time.

## Validation
- Regression contract authored, not executed.
- Migration/rollback, PostgreSQL/RLS/concurrency, provider sandbox, API, TypeScript/build and browser acceptance remain owner-deferred.
- GAP-102 remains PARTIAL.
