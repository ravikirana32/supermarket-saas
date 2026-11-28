# P110 — GR-07 notification alert acknowledgement and resolution workflow

## Delivered
- Migration `202611260091-gr07-notification-alert-workflow.sql` adds tenant-RLS protected alert workflow state, append-only event history and per-tenant escalation policies. Existing P109 alert events are backfilled; a trigger creates workflow records for future SLA alert events.
- `platform.notifications.delivery.manage` is granted to roles already holding `platform.roles.manage`. Acknowledgement, resolution and escalation-policy changes require recent MFA.
- Superadmin can list tenant alert workflows with chronological audit history, acknowledge and assign an alert to the current operator (or an explicitly supplied owner), and resolve it with a mandatory 8–2000 character note.
- Escalation policy supports enable/disable, acknowledgement delay, repeat interval and bounded maximum escalation count.
- `notification-alert-escalation-worker.mjs` claims due rows with `FOR UPDATE SKIP LOCKED`, records idempotent escalation events and advances bounded escalation counters. It does not send notifications or retry delivery.
- Contract and source probes cover terminal-state guards, resolution notes, due-time logic, maximum escalation and tenant/RLS/audit integration.

## Commands
- `pnpm test:notification-alert-workflow-contract`
- `pnpm verify:p110-notification-alert-workflow`
- `pnpm notifications:alert-escalation-worker` (schedule through the deployment scheduler)

## Operational notes
- Apply migration 091 after migration 090.
- Escalation is an operator queue state, not an external notification. No email/SMS dispatch is performed by this worker.
- Acknowledged/resolved actor and timestamp, owner, mandatory resolution note, escalation count and immutable event history are retained.
- Repeated worker execution is bounded by row locks, a per-workflow escalation counter and unique event keys.
