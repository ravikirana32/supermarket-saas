# P554 — Exchange carrier tracking worker concurrency leases

## Delivered
- Added lease owner and lease expiry columns with a database constraint requiring both to be null or both populated.
- Replaced unlocked due-row reads with an atomic CTE claim using FOR UPDATE SKIP LOCKED.
- Claimed rows receive a unique worker lease owner and two-minute expiry; attempts increment at claim time.
- Success/failure updates are fenced by the lease owner and clear the lease.
- Expired leases are eligible for reclaim after a worker crash or termination.
- Replaced the due index with a claim-oriented index.

## Validation
- Focused source contract authored, not executed.
- Migration/rollback, PostgreSQL/RLS/multi-worker concurrency, TypeScript/build, carrier sandbox/webhook and production acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
