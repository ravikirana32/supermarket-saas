# P114 — GR-07 Notification On-call Automatic Shift Handover

## Objective
Maintain ownership continuity for unresolved notification-alert workflows when an on-call shift expires, without overriding an explicit operator assignment or dispatching customer notifications.

## Delivered
- Migration `202611260095-gr07-notification-alert-automatic-oncall-handover.sql` extends the append-only workflow event allowlist with `handover_uncovered` and adds bounded lookup indexes.
- `notification-alert-oncall-handover-worker.mjs` scans expired shifts (including disabled historical shifts that still own unresolved work) in tenant-scoped transactions and locks candidate workflow/schedule rows with `FOR UPDATE SKIP LOCKED`.
- Only workflows still owned by the outgoing primary/backup operator, or unassigned workflows explicitly scoped to that schedule's team role, are eligible for automatic handover.
- Explicit manual assignments (`assigned_by_user_id` populated) are preserved. Resolved workflows are never changed.
- The worker selects the next enabled, active, currently running shift for the same team role; it validates active user membership and `platform.notifications.delivery.manage`, preferring primary then backup.
- Successful handover updates owner/role/assignment timestamp and appends a deterministic `handover` workflow event containing old/new schedule and operator evidence.
- When no eligible next-shift operator is active, an idempotent `handover_uncovered` event is recorded. The worker can hand over on a later run when a future shift becomes active.
- Tenant-scoped Superadmin history endpoint: `GET /platform/notifications/alerts/on-call-handovers?tenantId=<uuid>&limit=100`.
- Superadmin displays automatic handover and uncovered events. Uncovered unresolved workflows can be manually recovered through the existing recent-MFA and permission-gated `handover-to-oncall` action.

## Operational command

```bash
pnpm --dir backend/api notifications:oncall-handover-worker
```

Schedule this command with the deployment's process supervisor. It is bounded to 500 candidate workflows per tenant per pass. It does not send, retry or modify customer notifications.

## Safety and semantics
- Shift boundaries are compared as PostgreSQL `timestamptz` instants; stored IANA timezone remains display metadata, so DST transitions do not depend on worker-local timezone.
- A future next shift is not assigned before its start. An uncovered event is recorded while there is no currently active next shift; a later worker pass can hand over when coverage begins.
- An explicit operator assignment is not overwritten. Manual recovery continues to require recent MFA, `platform.notifications.delivery.manage` and an operator note.
- Event identity is deterministic per workflow + expired schedule + next schedule, and workflow row locks plus unique event keys protect concurrent/replayed worker runs.
- No customer delivery claim is made; this worker only changes the internal operator queue.

## Verification boundary
Contract/source probes, syntax checks and changed-file transpilation are run for P114. PostgreSQL migration apply/rollback, forced-RLS/cross-tenant isolation, concurrent worker execution, shift-boundary/DST acceptance and browser/E2E remain deferred to the final local validation window. No global gap status promotion is made; GAP-108 remains PARTIAL.
