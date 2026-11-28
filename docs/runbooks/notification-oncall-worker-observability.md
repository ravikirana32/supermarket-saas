# Notification on-call worker observability (P125)

## Scope

P125 adds process-local structured telemetry to the automatic shift-handover and acknowledgement-timeout/re-escalation workers. It does not add a persistent monitoring API or a durable cross-process metrics store.

## Events

- `worker_run_started`: worker name, unique run ID and start timestamp.
- `worker_tenant_batch_started`: sequential batch number (tenant identifiers are deliberately omitted).
- `worker_tenant_batch_completed`: batch duration.
- `worker_tenant_batch_failed`: batch duration and sanitized error class/SQLSTATE only.
- `worker_transaction_retry`: retry attempt, limit and sanitized error classification.
- `worker_transaction_retry_exhausted`: retry budget exhausted.
- `worker_run_completed`: outcome, duration, aggregate counters and the worker's business counters.

All events are JSON lines written through the worker logger. The run ID correlates events from one process invocation. Tenant IDs, SQL text, raw error messages, credentials and operator identifiers must not be added to these event payloads.

## Health projection

`createOnCallWorkerTelemetry().getHealth()` returns an in-memory snapshot with worker name, run ID, running/finished status, start time, last successful run timestamp and counters. The timestamp exists only in the current process; it is not a durable historical health API. A supervisor or log collector must retain events if cross-restart history is required.

## Counters

- Tenant batches started, succeeded and failed.
- Retry attempts and retry exhaustion count.
- Total tenant-batch duration in milliseconds.
- Last successful run timestamp for this process invocation.

The workers remain one-shot jobs. Existing graceful shutdown, tenant transaction rollback, bounded retry, advisory locks, RLS and manual-assignment protections remain unchanged.

## Operational checks

1. Run `pnpm verify:p125-oncall-worker-observability`.
2. Run both on-call workers in a non-production environment and confirm each run emits one start and one completion summary with the same run ID.
3. Trigger a retryable PostgreSQL failure in a disposable test environment and confirm retry events contain SQLSTATE only, not SQL or raw error text.
4. Confirm the log collector retains run IDs and event timestamps.
5. Treat missing `worker_run_completed` as an interrupted/unknown outcome; do not infer success from process start alone.

## Limitations

The metrics are process-local and emitted to logs. Persistent history, dashboard/API exposure, supervisor integration and production alert thresholds require a later increment and deployed validation. Source contract tests do not establish runtime or production acceptance.
