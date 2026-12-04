# P560 — Exchange carrier booking recovery worker concurrency leases

## Delivered
- Added durable recovery lease owner/expiry columns with a paired-nullability constraint.
- Replaced unlocked due-booking reads with atomic CTE claims using FOR UPDATE OF s SKIP LOCKED.
- Claimed rows receive a unique two-minute lease; expired leases are reclaimable after process interruption.
- Completion and failure updates are fenced by the lease owner and clear the lease.
- Retains P553 provider lookup-before-retry, stable idempotency, capped backoff and manual-review after eight attempts/definitive rejection.
- Replaced the due index with a claim-oriented index.

## Validation
- Focused source contract authored, not executed.
- Migration/rollback, PostgreSQL/RLS/multi-worker concurrency, TypeScript/build, carrier sandbox/webhook and production acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
