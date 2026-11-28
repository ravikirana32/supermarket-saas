# Notification on-call worker lifecycle runbook

## Workers

- `notification-alert-oncall-handover-worker.mjs`
- `notification-alert-handover-ack-worker.mjs`

Both are one-shot batch workers. A scheduler or process supervisor may start them periodically; do not run overlapping instances unless the deployment intentionally relies on the tenant/team advisory locks and `SKIP LOCKED` protections.

## Graceful stop

Send `SIGTERM` for normal deployment/restart and `SIGINT` for operator-initiated stop. The worker records a structured `worker_shutdown_requested` event, stops beginning additional tenant batches, and allows the current tenant transaction to finish or roll back through `withTenantWorkerTransaction`. The `finally` path then closes the PostgreSQL pool exactly once and emits `worker_shutdown_complete`.

A second signal is logged as `worker_shutdown_signal_repeated`; it does not start a second pool-close operation. If the current tenant batch exceeds the configured lifecycle warning interval (default 60 seconds), the worker emits `worker_shutdown_slow`. This is a warning, not a claim that the transaction was forcibly cancelled. PostgreSQL statement, lock and idle-transaction timeouts remain the transaction-level bounds.

## Operational guidance

1. Stop scheduling new invocations before a deployment.
2. Send `SIGTERM` to the active worker process.
3. Allow the process to exit after its current tenant batch and pool cleanup.
4. If `worker_shutdown_slow` appears, inspect PostgreSQL activity and worker logs before force-killing the process.
5. Restart the one-shot worker after deployment; uncommitted work is rolled back by PostgreSQL and remains eligible for the next run. Committed tenant batches remain committed.
6. Confirm the process exit status and `worker_shutdown_complete` log before declaring a graceful stop.

## Safety invariants

- A shutdown signal never starts a new tenant batch.
- The active tenant transaction is not intentionally interrupted by the lifecycle coordinator.
- Transaction rollback/retry behavior remains owned by `notification-oncall-worker-retry.mjs`.
- Tenant/team advisory locks, row locks, `SKIP LOCKED`, idempotent event keys, capacity checks and manual-assignment protection remain unchanged.
- No customer notification dispatch is added by these workers.

## Validation commands

From the repository root:

```bash
pnpm test:notification-oncall-p124-lifecycle-contract
pnpm verify:p124-oncall-worker-lifecycle
```

Live process-supervisor restart, PostgreSQL transaction interruption and deployed scheduler acceptance must be run in the final local validation window.
