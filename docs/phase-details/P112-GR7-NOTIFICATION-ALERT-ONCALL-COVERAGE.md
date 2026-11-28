# P112 — GR-07 Notification Alert On-call Schedule & Coverage Management

## Scope
Provide time-bounded operator coverage for notification-alert escalation with primary/backup selection, timezone-aware schedule metadata, conflict prevention and auditable lifecycle management.

## Delivered
- Tenant-scoped on-call schedule records with primary operator, optional backup, explicit start/end instants and IANA timezone.
- Recent-MFA and `platform.notifications.delivery.manage` protected schedule creation and disable operations; read endpoint requires delivery-read permission.
- Primary and backup must be active members of the selected team role and that role must carry notification delivery management permission.
- Overlapping schedules for either selected operator are rejected. Primary and backup cannot be the same user.
- Forced tenant RLS on schedule and audit tables; schedule events are append-only.
- Alert escalation worker selects the active authorized primary, then backup; if no scheduled operator is eligible it uses the existing severity-to-role routing fallback. Existing alert owners remain unchanged.
- Superadmin coverage editor, schedule list, disable action and explicit alert handover to the currently eligible on-call operator. Handover requires a reason, recent MFA and manage permission, and records workflow plus platform audit evidence.

## Safety boundaries
- Schedule selection changes alert ownership only; it does not send customer messages or trigger notification retries.
- No eligible primary/backup leaves the existing severity routing fallback in place; if that also has no eligible operator, the alert remains unassigned.
- Provider delivery state is not modified.

## Validation
- On-call selection/timezone contract: 11/11 PASS.
- Source integration assertions: 16/16 PASS.
- Changed TS/TSX transpilation: 3/3 PASS.
- Worker and probe Node syntax: PASS.
- PostgreSQL migration apply/rollback, forced-RLS runtime, concurrent schedule-conflict race, DST/browser acceptance and scheduled worker execution are deferred to final local validation.

## Gap status
GAP-108 remains PARTIAL. No global gap status promotion; global counts remain 194 unique gaps (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).
