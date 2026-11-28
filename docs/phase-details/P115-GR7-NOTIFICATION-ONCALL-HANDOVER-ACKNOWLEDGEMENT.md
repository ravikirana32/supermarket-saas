# P115 — GR-07 Notification On-call Handover Acknowledgement & Continuity Assurance

## Objective
Ensure a shift handover is not treated as complete merely because alert ownership changed. The incoming operator must explicitly accept or reject the handover, and unacknowledged handovers must become visible and optionally be re-escalated under a bounded tenant policy.

## Delivered source changes
- Migration `202611260096-gr07-notification-oncall-handover-acknowledgement.sql` adds tenant-RLS protected handover receipts and append-only receipt events, one pending receipt per workflow, acknowledgement deadlines and bounded re-escalation policy fields.
- A bounded worker synchronizes recent automatic/manual handover events into receipts, records overdue evidence idempotently, and optionally routes an overdue handover to another active authorized operator in the same on-call role.
- Controlled re-escalation is disabled by default, has a tenant-configured maximum, and never overwrites explicit manual assignment. If no alternate eligible operator exists, the overdue receipt remains visible for operator action.
- Incoming operator accept/reject endpoints require `platform.notifications.delivery.manage`, current ownership by the recipient and a mandatory 8–500 character note.
- Superadmin displays pending, accepted, rejected, overdue and superseded handovers, acknowledgement deadlines, operator response notes and append-only receipt event history. Tenant policy controls the deadline and optional bounded re-escalation.

## Safety and invariants
- Receipt/event reads and writes use tenant context and forced RLS. Receipt event history is append-only.
- A stale receipt, wrong operator, changed owner, resolved workflow or expired deadline cannot be acknowledged/rejected.
- Re-escalation is opt-in, capped at five and only chooses an active role member with notification delivery management permission.
- Explicit manual assignment is preserved; the worker changes internal alert ownership only and never sends or retries customer notifications.

## Validation
- Contract probe: 14/14 PASS.
- Source integration assertions: 18/18 PASS.
- Node syntax checks, package JSON parse and changed-file transpilation are reported in the P115 verification report.
- PostgreSQL migration apply/rollback, forced-RLS/cross-tenant, concurrent worker/replay, actual scheduler, and Superadmin operator E2E remain deferred to final local validation.

## Gap status
GAP-108 remains PARTIAL. No global gap status promotion; current register counts remain 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).
