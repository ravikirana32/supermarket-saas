# P113 — GR-07 Notification On-call Coverage Health & Shift Handover Reconciliation

## Objective
Detect operational gaps in on-call coverage, preserve evidence across reconciliation runs, and expose coverage health and operator workload to Superadmin without changing customer notification delivery behavior.

## Delivered
- Migration `202611260094-gr07-notification-oncall-coverage-health.sql` creates tenant-RLS protected current coverage findings and append-only finding events.
- Reconciliation worker `backend/api/scripts/notification-alert-oncall-coverage-health-worker.mjs` detects:
  - upcoming gaps after an enabled shift ending within the next 24 hours;
  - open notification alerts with no owner and no eligible active on-call operator;
  - unresolved alerts still owned by an operator whose recorded shift has ended and who has no current active shift;
  - overlapping enabled shifts that share an operator.
- Findings use deterministic tenant-scoped keys and upsert semantics. Stale findings transition to resolved with immutable event evidence; recurrence reopens the same finding identity with a new `opened` event.
- Read-only coverage health API returns summary counts, findings and current-shift operator workload.
- Superadmin notification operations view displays open/critical findings, upcoming gaps, finding details and workload by operator/shift.
- Pure contract helpers normalize finding keys, resolve stale identities and calculate workload utilization.

## Operational execution
Run the worker on a recurring schedule (recommended every 5 minutes) after migration 094 is applied:

```bash
pnpm --dir backend/api notifications:oncall-coverage-health-worker
```

The worker requires `DATABASE_URL` and uses the existing `DATABASE_SSL=true` setting when configured. It is bounded by tenant and finding limits; repeated execution is idempotent at the finding identity level. The worker records `refreshed` evidence at most once per hour for findings that remain active and `resolved` evidence when the condition disappears, limiting event growth during recurring execution.

## API
`GET /platform/notifications/alerts/on-call-coverage-health?tenantId=<uuid>` requires `platform.notifications.delivery.read`. It returns summary counts, up to 300 findings and current enabled-shift workload. Add `includeResolved=true` to include resolved findings.

## Safety and interpretation
- Coverage findings are operational evidence, not customer notification delivery statuses.
- No customer messages are dispatched, retried or cancelled by this worker.
- A coverage finding does not automatically reassign an alert. Existing ownership is preserved; handover remains an explicit operator workflow.
- Workload capacity is currently a visible baseline of five open alerts per operator, not a tenant-configurable staffing limit. It is informational and must not be treated as an SLA or an automated routing decision.
- Schedule timestamps remain explicit instants; timezone is retained for display/context. DST and local-browser acceptance remain part of final validation.

## Verification boundary
Contract and source integration checks validate deterministic helpers and source wiring. Migration execution, forced-RLS/cross-tenant isolation, worker concurrency, schedule race conditions, DST/browser acceptance and full Superadmin E2E are not claimed as runtime-verified and remain deferred to the final local validation window.
