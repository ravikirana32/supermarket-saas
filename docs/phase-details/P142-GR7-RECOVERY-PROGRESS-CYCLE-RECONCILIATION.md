# P142 — GR-07 Recovery Progress Cycle Reconciliation

## Objective
Reconcile the P141 cycle outcome projection against immutable incident event history without silently deleting orphaned projections or rewriting verified outcomes from an incomplete source trail.

## Delivered
- Append-only reconciliation audit with run ID, cycle ID, finding ID, action, mismatch details and before/expected snapshots.
- Per-finding transaction advisory lock shared by the event projection trigger and reconciliation worker.
- Reconciliation worker that defaults to dry-run; `--apply` is required to repair projection rows.
- Rebuilds start/last timestamps, event count, recovery/verification/exhaustion/reopen timestamps and outcome from source events.
- Detects missing projections, ordinary drift, orphan projections and cycle UUID collisions across findings.
- Repairs missing/drifted projections idempotently; does not delete orphan rows or auto-repair ambiguous identity collisions.
- Read-only Superadmin integrity summary and recent audit history.

## Outcome precedence
`verified` is terminal and wins over other outcomes; otherwise a later progress cycle after recovery marks the prior cycle `reopened`; otherwise `recovered`, then `exhausted`, then `in_progress`.

## Worker operation
- Dry run: `node backend/api/scripts/notification-oncall-recovery-progress-cycle-reconciliation-worker.mjs`
- Apply repairs: `node backend/api/scripts/notification-oncall-recovery-progress-cycle-reconciliation-worker.mjs --apply`
- Batch size: `ONCALL_RECOVERY_CYCLE_RECONCILE_BATCH_SIZE` (1–200; default 50 findings).
- For datasets larger than one batch, pass the previous run’s `nextFindingId` as `ONCALL_RECOVERY_CYCLE_RECONCILE_AFTER_FINDING_ID` and repeat until `nextFindingId` is null. A fresh full sweep starts without that cursor; skipped locked findings should be revisited in a fresh sweep.
- Requires `DATABASE_URL`; optional `DATABASE_SSL=true` enables TLS certificate validation.
- Worker emits JSON metrics and never sends customer notifications.

## Safety
- Event inserts and reconciliation acquire the same finding-scoped advisory transaction lock.
- Every detected discrepancy is audited. Repairs add a second append-only `repaired` record with before/expected snapshots.
- Orphan projection rows are reported but not deleted.
- Reused cycle UUIDs across multiple findings are reported as identity collisions and skipped for automatic repair.
- Verified outcomes are recomputed from source events; if a verification event exists, verified remains terminal.

## Validation still required
Apply/rollback migration 113 in PostgreSQL; exercise dry-run/apply on seeded missing, drifted, orphan and colliding fixtures; verify advisory-lock behavior with concurrent event inserts; reconcile audit immutability; inspect query plans and run API/UI E2E.
