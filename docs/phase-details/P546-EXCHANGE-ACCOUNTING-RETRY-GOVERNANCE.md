# P546 — Exchange accounting retry governance

## Delivered
- Added durable next-attempt scheduling and dead-letter timestamps to exchange accounting orchestration.
- Failed orchestration attempts use capped exponential backoff (30 seconds base, one-hour cap) and dead-letter after eight attempts.
- The backlog selector and orchestrator claim only due retries; stale processing leases remain recoverable.
- Added a finance journal-manage + recent-MFA endpoint to manually retry dead-lettered quote orchestration after operator review.
- Manual retry resets the attempt budget and resumes through the same idempotent COGS/sale-journal path.

## Validation
- Source contract authored, not executed.
- Migration/rollback, worker concurrency, PostgreSQL/RLS, TypeScript/build and finance acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
