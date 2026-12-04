# P489 — Seller reserve exception lifecycle and replay hardening

## Delivered
- Serialize proposal lifecycle by locking the tenant-owned source exception row.
- Prevent duplicate pending proposals and new proposals after an approved disposition.
- Permit a fresh proposal after a rejected request.
- Bind idempotency replay to exception, action, rationale, evidence reference and correction journal; mismatched replay returns conflict.
- Extend the P488 source regression contract.

## Validation
- Regression contract authored, not executed.
- PostgreSQL row-lock/concurrency, API, build and browser acceptance remain owner-deferred.
- GAP-182 remains PARTIAL.
