# P591 — Exchange refund provider-reference uniqueness

## Delivered
- Serialized provider refund-reference consumption during refund confirmation with a transaction-scoped PostgreSQL advisory lock.
- Rejects a provider refund reference already assigned to another exchange refund in the same tenant.
- Added partial unique index on tenant/provider refund reference for non-null references.
- Migration preflight fails with an explicit manual-review error if historical duplicates exist; it does not rewrite refund records or immutable events.
- Added rollback for the unique index and a focused regression contract.

## Validation
- Contract authored, not executed.
- Migration/rollback, PostgreSQL concurrency, API/build/browser, finance and Razorpay sandbox acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
