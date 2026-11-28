# Runbook — Recovery Progress Cycle Reconciliation

## Inspect first (safe default)
Run the worker without flags. It reports and audits drift but does not alter cycle projections:

```bash
node backend/api/scripts/notification-oncall-recovery-progress-cycle-reconciliation-worker.mjs
```

## Apply deterministic repairs
Only after reviewing the dry-run output and audit rows, run:

```bash
node backend/api/scripts/notification-oncall-recovery-progress-cycle-reconciliation-worker.mjs --apply
```

For more than one batch, repeat with `ONCALL_RECOVERY_CYCLE_RECONCILE_AFTER_FINDING_ID=<nextFindingId>` from the prior JSON result until `nextFindingId` is null. Start a fresh sweep without a cursor to revisit findings skipped because another transaction held their advisory lock. The worker repairs missing and drifted projections from immutable source events. It never deletes orphan projections and skips cycle IDs reused across findings. Resolve those manually after reviewing the source history; do not force a merge.

## Audit review
Use Superadmin → Notification delivery → Cycle projection integrity, or query:

```sql
SELECT run_id, cycle_id, finding_id, action, mismatch, before_snapshot, expected_snapshot, created_at
FROM identity.notification_oncall_recovery_progress_cycle_reconciliation_audit
ORDER BY created_at DESC
LIMIT 200;
```

Audit rows are append-only. A `detected` row followed by `repaired` for the same cycle/run records the before/expected projection. `orphan_projection` and `identity_collision` require operator review.

## Safety notes
- Do not run `--apply` before migration 113 is applied.
- Keep the worker batch size between 1 and 200.
- The worker requires database connectivity and uses finding-scoped advisory locks shared with event projection inserts.
- No customer or operator notifications are sent.
