# P588 — Exchange payment reference consumption uniqueness

## Delivered
- Serialized confirmed provider payment-reference consumption using a transaction-scoped PostgreSQL advisory lock.
- Rejected reuse of a provider payment reference already bound to another confirmed exchange attempt.
- Rejected a second confirmed payment attempt for the same exchange settlement.
- Added partial unique indexes for tenant-scoped confirmed provider references and one confirmed attempt per settlement.
- Added migration preflight checks that stop with explicit errors if historical duplicate references or multiple confirmed attempts already exist; no historical rows are rewritten.
- Added a focused source regression contract and rollback for the two indexes.

## Validation
- Contract authored, not executed.
- Migration/rollback, PostgreSQL concurrency, API/build/browser and Razorpay sandbox acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
