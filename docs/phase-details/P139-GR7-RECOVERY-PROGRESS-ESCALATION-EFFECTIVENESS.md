# P139 — GR-07 Recovery Progress Escalation Effectiveness

## Objective
Make stalled recovery progress escalation measurable and auditable without changing the P138 escalation state machine or conflating acknowledgement, recovery completion, closure verification and incident resolution.

## Delivered
- Added a bounded date-range effectiveness API for a maximum 366-day window.
- Aggregates overdue findings, escalation events, acknowledgement/rejection outcomes, exhausted escalations, manual takeovers and verified closures by severity.
- Reports escalation-to-acknowledgement and overdue-to-escalation response percentiles (P50/P95) from immutable incident events.
- Adds operator outcome/workload aggregates using event actors and the configured escalation owner recorded in event metadata.
- Adds a paginated, filterable immutable progress-escalation event-history API. Finding IDs are UUID-validated and event types are allow-listed.
- Adds Superadmin effectiveness tables and recent event-history visibility.
- Adds partial indexes for bounded event-type/time queries and overdue-finding severity queries.
- Adds date-range and percentile contract coverage.

## Metric interpretation
- Durations are elapsed minutes between the earliest matching events per finding within the selected date window. The historical event model does not yet persist a first-class cycle identifier on every progress event, so these aggregates are not represented as exact per-cycle cohort statistics.
- P50/P95 use PostgreSQL `percentile_cont`; the pure helper contract separately verifies deterministic nearest-rank percentile behavior for local calculation use.
- Missing event pairs are excluded from duration samples. Empty samples return null percentiles.
- Operator aggregation is based on event actor identity, falling back to the escalation owner UUID in escalation event metadata. It is operational activity, not a performance rating.

## Security and operational boundaries
- Read endpoints require `platform.notifications.delivery.read`.
- Date windows are validated and bounded to 366 days.
- Event type filters are allow-listed; finding identifiers must be UUIDs.
- Incident events remain append-only; this phase adds indexes only and does not mutate historical evidence.
- No customer or operator notifications are dispatched.

## Local validation still required
- Apply/rollback migration 110 against PostgreSQL.
- Validate percentile SQL and query plans on representative event volumes.
- Verify event-history pagination and filter behavior with real database data.
- Run full dependency-backed API/Superadmin builds and browser E2E.
- Confirm Superadmin permission and date-window behavior with real platform sessions.
