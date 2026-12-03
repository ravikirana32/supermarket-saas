# P358 — Cross-tenant external carrier leg synchronization

## Delivered
- Signed parent-run carrier events now synchronize the corresponding external carrier status, tracking code and parent run ID into each child tenant's delivery record.
- Added tenant-scoped immutable delivery external-carrier event evidence and event-ID deduplication.
- Per-delivery sync is idempotent and protects against stale provider timestamps; duplicate parent webhooks retry incomplete child synchronization.
- Store delivery list API now returns external carrier status/tracking/time separately from the internal delivery status.
- Internal delivery status, order status and recipient proof/OTP gates are not bypassed. Provider "delivered" remains awaiting recipient proof.

## Boundaries
- This is external carrier state convergence, not a replacement for the store delivery state machine or recipient proof workflow.
- Local migration/RLS/concurrency/build/typecheck/test/browser/provider acceptance remains owner-deferred.
