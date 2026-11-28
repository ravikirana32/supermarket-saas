# P97 Delivery Report — GR-07 Signed Late-Capture Refund Confirmation & Finance Accounting

**Phase:** P97  
**Baseline:** P96 cumulative release  
**Status:** Implementation complete; runtime/database/provider validation deferred.

## Delivered
- Dedicated provider webhook endpoints for late-capture refund confirmation and failure, signed with HMAC-SHA256 over the exact raw request body and timing-safe signature comparison.
- Webhook endpoints accept explicit tenant identity without requiring an operator session; all work is performed in a tenant-scoped database transaction. All operator routes retain their existing authentication and tenant-context middleware.
- Exact provider code, refund reference, amount and currency validation against the locked dispatch/obligation records.
- Append-only, forced-tenant-RLS callback evidence with unique tenant/provider/event identity, identical-payload replay handling, event-ID reuse protection and contradictory terminal outcome rejection.
- New obligations recognize customer refund payable at obligation creation when finance is initialized. Confirmed callbacks post the balanced settlement journal; failed callbacks leave the payable outstanding. The callback path creates a missing recognition entry for legacy obligations when finance is initialized.
- Transactional customer refund-status notification with deterministic idempotency key.
- POS refund-due/confirmed/failed presentation.
- Corrected composite uniqueness required by P95/P96 tenant-scoped foreign keys and repaired the P96 dynamic RLS policy SQL.
- Updated package scripts, migration guide, roadmap, phase tracker, master gap history and phase detail.

## Validation results
- P97 callback contract: 12/12 PASS.
- P97 source verification: 12/12 PASS.
- P96 source verification: 11/11 PASS.
- P96 dispatch contract: 10/10 PASS.
- P95 source verification: 8/8 PASS.
- P95 late-capture contract: 9/9 PASS.
- Changed TypeScript/TSX syntax transpilation: 6/6 PASS.
- Node script syntax and package JSON parse: PASS.
- `tsc --noEmit -p backend/api/tsconfig.json` could not run because dependencies/type declarations are not installed in this extracted workspace (`@types/node` missing); this is not reported as a pass.

## Deferred validation and known limitation
- PostgreSQL migration execution, tenant-RLS isolation tests, concurrency/locking tests, provider HMAC sandbox callbacks, notification delivery, dependency-backed typecheck/build, and full POS/refund/finance E2E remain for final local validation.
- P95/P96 obligations created before P97 are not backfilled into finance journals automatically. A controlled backfill/reconciliation is required before historical finance balances can be considered complete.
- Finance must be initialized in the callback currency and have an open fiscal period; otherwise the callback transaction fails closed without recording a partial outcome.
- GAP-108 remains PARTIAL. No global gap status promotion is claimed. Register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.
