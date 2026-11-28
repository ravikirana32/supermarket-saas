# Notification on-call worker history (P126)

## Purpose
P126 persists execution history for the automatic shift-handover and acknowledgement-timeout/re-escalation workers. The Superadmin notification-delivery operations view reads the history for the selected tenant.

## Deployment prerequisite
Apply migration `202611260098-gr07-notification-oncall-worker-history.sql` before enabling the P126 worker code. The worker telemetry writer is deliberately best-effort: if the history tables are absent or unavailable, alert ownership processing continues and a sanitized `worker_telemetry_persistence_failed` warning is emitted. Durable history is not available until the migration is applied.

## Data model
- `identity.notification_oncall_worker_runs`: global operational run metadata, status, timestamps, duration, aggregate counters and stats.
- `identity.notification_oncall_worker_batches`: tenant-scoped batch lifecycle and duration. FORCE RLS uses `app.tenant_id`.
- `identity.notification_oncall_worker_events`: tenant-scoped retry/retry-exhaustion events with attempt counts, SQLSTATE and error class. FORCE RLS uses `app.tenant_id`.

Run summaries intentionally do not store tenant or operator identifiers. Batch and retry records are tenant-scoped. Raw error messages, SQL statements, credentials and notification content are never stored.

## Status semantics
- `running`: a worker run/batch has started and has not recorded completion.
- `succeeded`: work completed successfully.
- `failed`: the worker/batch ended with a failure.
- `interrupted`: a prior running record exceeded the two-hour stale threshold and was reconciled on a subsequent worker start/tenant batch.

An interrupted state is a stale-record inference, not proof of the precise process exit cause.

## Superadmin access
Use the Notification delivery operations panel, enter the tenant UUID and load the page. The worker-history panel shows recent global run summaries and last successful run timestamps, plus batch and retry details for the selected tenant. API access requires `platform.notifications.delivery.read`.

## Operational checks
1. Confirm migration 098 is applied.
2. Confirm both on-call workers run with the same application database role used for tenant-scoped worker operations.
3. Check `worker_telemetry_persistence_failed` logs if run/batch history is missing.
4. Check `running` records older than two hours; the next same-worker run marks stale run records interrupted, and the next processing of a tenant marks that tenant's stale batches interrupted.
5. Investigate repeated retry-exhaustion SQLSTATEs and failed batches before changing capacity policies.
6. Do not use the history endpoint as a substitute for PostgreSQL, process-supervisor or end-to-end health checks.

## Final acceptance
Validate migration apply/rollback, forced RLS, cross-tenant denial, worker writes, API reads, real crash/restart reconciliation, Superadmin browser behavior and production log/supervisor integration in the final local acceptance window.
