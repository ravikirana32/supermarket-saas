# P614 — Commerce dispute evidence reconciliation leases and worker

## Delivered
- Tenant-scoped two-minute reconciliation lease token/expiry for commerce order-dispute evidence submissions.
- Manual and scheduled provider lookups share the same owner-token-fenced service method.
- Reconciliation attempt count, last reconciliation timestamp/error and next due time are persisted.
- Pending/unknown results use capped exponential backoff and stop automatic polling after ten attempts; manual review remains available.
- Added active-tenant scheduled provider-read worker, package commands, migration/rollback, contract and runbook.

## Validation
- Focused source regression contract authored, not executed.
- Migration/rollback, PostgreSQL/RLS, multi-worker/manual overlap, provider sandbox, TypeScript/build and browser acceptance remain owner-deferred.
- GAP-139 remains PARTIAL.
