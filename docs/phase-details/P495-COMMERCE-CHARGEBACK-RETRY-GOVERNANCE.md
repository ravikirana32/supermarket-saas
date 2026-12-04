# P495 — Commerce chargeback posting retry governance

## Delivered
- Added durable next-attempt, last-attempt, dead-letter timestamp and retry-policy version fields to the chargeback posting outbox.
- Pending posting worker now honors next-attempt time and applies capped exponential backoff.
- Ten failed attempts move an item to dead-lettered rather than retrying indefinitely.
- Added tenant-scoped manual retry for dead-lettered items, requiring finance journal-management permission and recent MFA. Existing posted ledger evidence prevents retry.
- Superadmin dispute workspace displays posting status, attempts, next attempt and last error, with manual retry control.

## Validation
- Regression contract authored, not executed.
- Migration/rollback, PostgreSQL/RLS, worker concurrency, TypeScript/build and browser acceptance remain owner-deferred.
- External provider chargeback automation is not delivered. GAP-139 remains PARTIAL.
