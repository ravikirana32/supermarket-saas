# P99 Delivery Report — GR-07 Controlled Late-Capture Refund Retry

## Delivered
- Migration 083 creates forced-tenant-RLS, append-only operator retry authorization history and grants `billing.late_capture_refund.retry`.
- Added a transactionally locked retry service. Only definitive `failed`/`rejected` dispatches are eligible; `submitted`, `dispatching` and `outcome_unknown` are blocked.
- Requires recent MFA, explicit permission, operator reason and idempotency key.
- Reuses the dispatch aggregate with a fresh provider idempotency key, appends retry and dispatch events, reopens the refund obligation for controlled dispatch and clears the prior provider reference from the active attempt while retaining it in audit history.
- Bounded total dispatch attempts to ten; worker now increments attempt count rather than resetting it.
- Added POS operator recovery action and clear queued/not-confirmed messaging.

## Safety boundaries
No bill/tender/stock/sales journal mutation. Provider acceptance is not confirmation. Unknown outcomes must be reconciled before retry. Previous callback, dispatch and retry evidence remains append-only.

## Validation
See P99-VERIFICATION-REPORT.md. PostgreSQL/RLS/MFA/provider sandbox and full E2E are deferred for final local validation.
