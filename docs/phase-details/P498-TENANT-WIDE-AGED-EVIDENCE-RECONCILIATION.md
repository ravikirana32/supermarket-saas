# P498 — Tenant-wide aged evidence reconciliation

## Delivered
- Extended the stale evidence-submission query to support active-tenant-wide discovery or optional single-dispute scope.
- Queue includes dispute ID, provider code, provider dispute ID, submission reference, status and last-updated time.
- Added tenant-wide queue preview and batch reconciliation endpoints, capped at 25 records.
- Every item is reconciled using its own dispute ID and the existing provider identity-checked status lookup; errors are isolated per item.
- Added RefundDisputes tenant-wide queue and operator controls with recent-MFA and existing reconciliation permission enforcement.

## Validation
- Regression contract authored, not executed.
- PostgreSQL/RLS, provider sandbox, API, TypeScript/build and browser acceptance remain owner-deferred.
- GAP-102 remains PARTIAL; no provider certification is claimed.
