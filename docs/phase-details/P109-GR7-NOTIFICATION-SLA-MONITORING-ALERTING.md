# P109 — GR-07 Notification Delivery SLA Monitoring & Operational Alerting

## Objective
Provide tenant-scoped delivery health metrics, age-based attention signals, fallback effectiveness and deduplicated operational alert evidence without changing dispatch/retry behavior.

## Delivered
- Added a pure SLA evaluation contract for aged pending messages, unknown provider outcomes, provider failure spikes and fallback failure spikes.
- Added tenant-scoped `/platform/notifications/sla` read API with configurable query window and pending-age threshold. It reports provider-confirmed delivery, provider failures, aged pending, unknown outcomes and fallback effectiveness. It never treats HTTP send acceptance as delivered.
- Added append-only `identity.notification_sla_alert_events` with forced tenant RLS and unique `(tenant_id, alert_key, window_started_at)` deduplication.
- Added a bounded alert worker that evaluates tenant aggregates and inserts one event per alert key/time bucket. It does not retry or dispatch notifications.
- Added Superadmin SLA summary visibility to the notification delivery workspace.
- Added environment thresholds and contract/source verification scripts.

## Operational configuration
- `NOTIFICATION_SLA_PENDING_MINUTES` (default 30)
- `NOTIFICATION_SLA_UNKNOWN_MINUTES` (default 30)
- `NOTIFICATION_SLA_PROVIDER_FAILURE_COUNT` (default 10 in a rolling hour)
- `NOTIFICATION_SLA_FALLBACK_FAILURE_COUNT` (default 5 in a rolling hour)
- `NOTIFICATION_SLA_ALERT_WINDOW_MINUTES` (default 60; deduplication bucket)

Run with `pnpm notifications:sla-alert-worker` from the repository root. Schedule it using the deployment's existing worker scheduler. The alert table is immutable evidence; repeated runs in the same bucket do not duplicate events.

## Safety and interpretation
- Tenant scope is applied before API reads; alert events have forced RLS.
- Destinations and notification payloads are not returned.
- Provider-confirmed `delivered` is the only delivery success signal.
- SLA alerts are operational signals, not automatic retry instructions.
- Fallback delivery rate is a count-based observed rate for the requested window, not a guarantee of provider availability.

## Validation boundary
Contract probes and source assertions are included. Migration application, database RLS, worker scheduling, query plans, concurrency, real provider callbacks and full UI/E2E remain deferred to final local validation. No global gap status is promoted by this phase.
