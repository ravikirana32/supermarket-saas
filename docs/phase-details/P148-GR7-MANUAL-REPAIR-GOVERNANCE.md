# P148 — GR-07 Manual Repair Governance

## Outcome
P148 adds a durable operator-controlled manual repair work queue for P146 discrepancy cases. It adds the persistence model, a domain contract, and MFA/permission-protected platform API endpoints.

## Delivered
- One active manual repair task per open discrepancy case, enforced by a partial unique index.
- Priority, owner, assigner, assignment time and due-at SLA fields.
- Lifecycle states: queued, assigned, in_progress, pending_verification, verified, rejected and cancelled.
- Assignee-only work start; evidence required before submission for independent verification.
- Independent reviewer separation: the assigned operator cannot verify or reject their own work.
- Append-only event and evidence metadata tables, with SHA-256 format validation for optional evidence digest references.
- Queue API returns bounded tasks and summary counts including overdue work.
- API mutations require recent MFA and `platform.notifications.delivery.manage`; queue read requires `platform.notifications.delivery.read`.
- P145–P147 audit event types are retained in the expanded operations-audit constraint.

## API surface
Base: `/platform/notifications/on-call-recovery-progress-cycle-integrity/manual-repairs`
- `GET /` — bounded queue and SLA summary.
- `POST /` — create task for an open discrepancy case.
- `PUT /:taskId/assignment` — assign or reassign an operator.
- `POST /:taskId/transition` — start, submit, independently verify/reject, or cancel.
- `POST /:taskId/evidence` — append evidence metadata.

Binary evidence upload is intentionally not implemented; evidence can reference approved storage using `referenceUri`. The digest field is validated but this API does not calculate file hashes. Do not treat a client-provided digest as proof of file integrity.

## Workflow controls
- Duplicate active tasks are blocked at the database layer.
- Tasks cannot be created for closed discrepancy cases.
- `pending_verification` requires at least one evidence record.
- `verified` and `rejected` require an actor other than the assignee.
- Terminal states cannot be reopened by the transition API.
- Overdue status is derived from due time for active tasks; this phase does not dispatch external notifications.

## Validation boundary
Contract and static source checks are included. PostgreSQL migration execution, permission/MFA runtime tests, concurrency tests, file-storage integration, UI/browser workflows and live SLA escalation remain pending. The Superadmin dashboard presentation is carried into P149; P148 exposes the queue API and summary data only.
