# P556 — Restore leased exchange carrier tracking worker source

## Delivered
- Restored the complete exchange carrier tracking worker source after the previous tree update had accidentally written the intended worker blob SHA as literal file content.
- Preserved P554 leased claim implementation: unique worker lease owner, two-minute expiry, FOR UPDATE SKIP LOCKED, attempt-on-claim accounting, lease-owner-fenced completion/failure updates and expired-lease reclaim.
- Strengthened the source contract to assert executable source length, imports, runOnce and lease SQL, and to reject hash-only file content.

## Validation
- Regression contract authored, not executed.
- Migration/rollback, PostgreSQL/RLS/multi-worker concurrency, TypeScript/build, carrier sandbox/webhook and production acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
