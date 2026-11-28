# P134 — GR-07 Recovery SLA Breach Management

## Objective
Make recovery warning and SLA breach states durable, observable and explicitly reviewable by platform operators without conflating review, recovery completion or incident resolution.

## Implementation
- Migration 105 adds a per-cycle SLA basis timestamp, warning and breach timestamps, and review actor/time/note fields.
- `notification-oncall-recovery-sla-monitor-worker.mjs` scans active uncovered findings using severity-specific P133 thresholds. It uses `FOR UPDATE SKIP LOCKED`, database time, and unique event keys derived from the recovery cycle basis.
- A changed claim/uncovered basis resets the review state for the new SLA cycle.
- The worker emits immutable warning and breach timeline events. It never dispatches customer notifications.
- A read-only breach queue API reports warning, unreviewed breach, reviewed breach and critical breach counts.
- A current breach can be reviewed once by a platform operator. The action requires recent MFA and manage permission and records an immutable incident event plus platform audit event.
- Superadmin displays breach age, severity, recovery owner and review action. Reviewing a breach does not complete recovery or resolve the incident.

## Validation boundaries
Source contract probes, static checks and TypeScript transpilation are not PostgreSQL integration tests or production acceptance. Migration apply/rollback, multi-worker lock/idempotency behavior, live MFA/permission/audit APIs, full builds, browser E2E and scheduler cadence remain final local validation tasks.

## Gap status
No master gap is promoted by this phase. GAP-108 remains PARTIAL pending evidence-based final acceptance.
