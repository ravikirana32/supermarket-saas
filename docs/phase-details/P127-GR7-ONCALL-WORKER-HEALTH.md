# P127 — GR-07 Worker Heartbeat and Operational Health

## Scope
Persist heartbeat and last-successful-run metadata for the two on-call workers, classify worker health, retain operational findings, expose a permission-protected Superadmin API and provide acknowledgement with MFA and audit evidence.

## Delivered
- Migration `202611260099-gr07-notification-oncall-worker-health.sql` adds platform-wide worker heartbeat and health-finding tables.
- Worker telemetry writes a heartbeat at run start, refreshes it every configured interval while running, and writes final process state and last-successful-run time at completion.
- Added health states: `healthy`, `delayed`, `stale`, `failed` and `unknown`.
- Added configurable delayed, stale and running-heartbeat thresholds.
- Added scheduled monitor command `pnpm --dir backend/api notifications:oncall-health-monitor`; schedule it at one-minute cadence after migration 099 is applied.
- Health findings are persisted, de-duplicated while open and automatically resolved when the worker returns to healthy state.
- Added `GET /platform/notifications/on-call-worker-health`, protected by `platform.notifications.delivery.read`.
- Added MFA-protected finding acknowledgement requiring `platform.notifications.delivery.manage`, an operator note and an audit event.
- Superadmin displays worker heartbeat, health state, last successful run, open/resolved findings and acknowledgement status.
- Platform-wide health records contain no tenant IDs or operator secrets. Tenant-scoped batch/event data remains under the P126 forced-RLS tables.

## Configuration
- `ONCALL_WORKER_HEARTBEAT_SECONDS` (default 15; bounded 5–300).
- `ONCALL_WORKER_DELAYED_SECONDS` (default 300; bounded 60–3600).
- `ONCALL_WORKER_STALE_SECONDS` (default 900; bounded above delayed and at most 86400).
- `ONCALL_WORKER_RUNNING_STALE_SECONDS` (default 60; bounded 30–600).

## Operational states
- `healthy`: recent heartbeat or successful scheduled execution.
- `delayed`: heartbeat exceeds the delayed threshold.
- `stale`: heartbeat exceeds the stale threshold.
- `failed`: most recent execution failed.
- `unknown`: no heartbeat has been recorded.

## Validation
P127 health contract: 12/12 PASS. P127 source integration: 13/13 PASS. P114–P126 source regression verifiers pass. Changed Node syntax, TypeScript/TSX transpilation and package JSON parsing pass.

## Final local validation still required
Apply/rollback migration 099 on PostgreSQL; execute the monitor against seeded heartbeat rows; verify stale/delayed/failed/healthy transitions, concurrent finding upserts, MFA acknowledgement/audit, worker heartbeat interval behavior, API query execution and Superadmin browser E2E. Configure the monitor in the deployment scheduler. Source probes do not establish live database or deployed success.
