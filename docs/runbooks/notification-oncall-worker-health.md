# On-call Worker Health Runbook

## Deployment prerequisites
1. Apply database migration `202611260099-gr07-notification-oncall-worker-health.sql` after migration 098.
2. Configure the four `ONCALL_WORKER_*` threshold variables or retain defaults.
3. Schedule `pnpm --dir backend/api notifications:oncall-health-monitor` every minute using the deployment scheduler/process supervisor.
4. Keep both existing handover workers scheduled; the monitor observes them but does not start or restart them.
5. Grant Superadmin read access through `platform.notifications.delivery.read`; grant acknowledgement access through `platform.notifications.delivery.manage` and require recent MFA.

## Health interpretation
- Healthy: recent heartbeat or successful run.
- Delayed: activity has exceeded the delayed threshold.
- Stale: activity has exceeded the stale threshold.
- Failed: latest run ended unsuccessfully.
- Unknown: no worker heartbeat exists yet.

## Recovery procedure
1. Refresh Superadmin Notification Delivery Operations and inspect worker health and recent run history.
2. Inspect finding type, age, last successful run and run history. Do not expose tenant IDs or raw database errors in tickets/logs.
3. Check scheduler execution and worker process logs. Confirm database connectivity and that migration 099 is applied.
4. Correct the underlying issue and allow the normal worker schedule to run. The monitor resolves the open finding after health returns to healthy.
5. Acknowledge an open finding only after an operator has reviewed it; enter a reason of at least eight characters. The action requires recent MFA and is audited.
6. Do not manually edit heartbeat or finding rows to hide a failure.

## Safety
The health monitor reads only the two allow-listed on-call worker names. It does not process alerts, dispatch customer notifications or modify tenant business data. Tenant batch and retry history remains protected by P126 forced RLS.

## Acceptance checks
Run the P127 contract/source probes, then complete live PostgreSQL heartbeat/finding transition tests, scheduler test, API authorization tests and Superadmin E2E in the final local validation window.
