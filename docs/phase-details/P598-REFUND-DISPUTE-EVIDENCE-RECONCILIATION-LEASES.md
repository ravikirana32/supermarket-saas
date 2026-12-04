# P598 — Refund-dispute evidence reconciliation leases

## Delivered
- Added a durable tenant-scoped reconciliation lease token and expiry to refund-dispute evidence submissions.
- Provider status reconciliation claims the submission row under lock and rejects a second active claimant.
- Lease-token ownership is required when recording lookup failure or applying the provider status result.
- Successful and failed provider lookups release the lease. Two-minute expiry allows abandoned claims to recover after process termination.
- Stale reconciliation queue excludes submissions with active leases.

## Validation
- Focused source regression contract authored, not executed.
- Migration/rollback, PostgreSQL/RLS, multi-worker concurrency, provider sandbox, API, TypeScript/build and browser acceptance remain owner-deferred.
- GAP-102 remains PARTIAL.
