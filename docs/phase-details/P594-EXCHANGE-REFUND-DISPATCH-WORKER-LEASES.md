# P594 — Exchange refund dispatch worker leases

## Delivered
- Added a tenant-scoped lease table keyed by exchange settlement with a unique lease token, owner, expiry and forced RLS.
- Exchange refund dispatch now acquires/reclaims a two-minute lease inside the settlement transaction before external provider calls.
- Concurrent dispatch attempts fail with an explicit active-lease conflict.
- Lease owner deletes only its own lease token in a finally block, including provider errors and early returns after claim.
- Background reconciliation worker skips settlements with an active lease.
- Added rollback and a focused regression contract.

## Validation
- Contract authored, not executed.
- Migration/rollback, PostgreSQL/RLS, multi-worker concurrency, API/build/browser and Razorpay sandbox acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
