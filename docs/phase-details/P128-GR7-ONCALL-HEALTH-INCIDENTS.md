# P128 — GR-07 Worker Health Escalation and Incident Management

## Objective
Turn persistent worker-health findings into an auditable incident lifecycle with acknowledgement SLA, manual ownership, escalation and explicit resolution.

## Delivered
- Migration `202611260100-gr07-notification-oncall-health-incidents.sql` adds acknowledgement due time, incident owner, escalation count/time, resolution note and incident event history.
- Active incident uniqueness now spans `open`, `acknowledged` and `escalated` states, preventing a second incident for the same worker while an existing incident is active.
- Health reconciliation opens an incident with a bounded acknowledgement SLA, updates occurrence evidence, and resolves active incidents after worker health recovers.
- A dedicated escalation worker claims due unacknowledged incidents with `FOR UPDATE SKIP LOCKED`, moves them to `escalated`, and appends timeline evidence. It does not dispatch customer notifications.
- Platform APIs support audited acknowledgement, active-user assignment and explicit resolution. Mutations require recent MFA and `platform.notifications.delivery.manage`.
- Superadmin displays SLA due time, incident owner, escalation count, actions and incident timeline.

## Configuration
- `ONCALL_HEALTH_ACK_SLA_MINUTES`: 5–1440 minutes; default 15.
- `ONCALL_HEALTH_ESCALATION_BATCH_SIZE`: 1–100; default 25.
- Schedule `pnpm --dir backend/api notifications:oncall-health-incident-escalation-worker` alongside the existing health monitor.

## Safety
- Incident events contain operational metadata only; no customer notification is sent.
- Assignment is limited to active platform users.
- A finding is considered active while open, acknowledged or escalated.
- Automatic health recovery can resolve active incidents; manual resolution requires an operator note.
- A new finding can be created after a resolved incident if the worker becomes unhealthy again.

## Verification and acceptance
Run `pnpm --dir backend/api verify:p128-oncall-health-incidents` and `pnpm --dir backend/api verify:p127-oncall-worker-health`.

Source-level verification does not prove live PostgreSQL behaviour. Migration 100 apply/rollback, SLA scheduler execution, concurrent `SKIP LOCKED` escalation, API MFA/audit, Superadmin browser E2E and deployed scheduling remain final local acceptance items.
