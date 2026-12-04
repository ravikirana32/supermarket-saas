# P608 — Chargeback posting worker leases

## Delivered
- Added durable processing status, lease token and lease expiry to the chargeback posting outbox.
- Workers claim pending-due or expired-processing items under row lock and atomically set a two-minute lease.
- Due time and lease expiry are rechecked during claim, preventing a second worker from bypassing retry backoff after selecting an item earlier.
- Posting transaction requires the worker's lease token.
- Success clears lease and marks posted; failure clears lease and applies existing capped exponential backoff/dead-letter policy.
- Expired processing claims are eligible for recovery after worker crash.

## Validation
- Focused source regression contract authored, not executed.
- Migration/rollback, PostgreSQL/RLS, multi-worker concurrency, finance, TypeScript/build and provider acceptance remain owner-deferred.
- GAP-139 remains PARTIAL.
