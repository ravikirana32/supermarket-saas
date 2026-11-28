# GR-07 Recovery Cycle Reconciliation Operations (P143–P144)

## Purpose
P143 schedules the P142 cycle projection reconciler, retains durable run/health history, detects stale executions, and exposes the last successful run and recent operations in Superadmin.

## Schedule registration
Register this command with the deployment's cron, systemd timer, Kubernetes CronJob, or process scheduler:

```bash
pnpm notifications:oncall-cycle-reconciliation-scheduler
```

Invoke it every five minutes. The database policy enforces the actual cadence (default 15 minutes), so frequent scheduler ticks do not create extra reconciliation work. The scheduler uses a PostgreSQL advisory lock to prevent overlapping executions.

## Safe defaults
- Schedule enabled; 15-minute interval.
- Mode `dry_run`.
- Apply disabled.
- Stale run threshold 60 minutes.
- Warning threshold: one integrity issue.
- Critical threshold: 50 issues, or any cycle identity collision.
- Manual Superadmin requests always queue a dry-run.

The scheduler invokes the P142 worker and records run status, duration, health, metrics and errors. It marks abandoned `running` records as `stale` after the configured threshold. Operations audit history is append-only.

## P144 approval governance (required before apply)

P144 supersedes the direct-SQL apply instructions from the original P143 runbook. **Do not enable apply by direct SQL.** A production repair must be approved against a successful dry-run and the exact findings snapshot.

Safe defaults remain dry-run, apply disabled, two-person approval required, and a 30-minute approval expiry. Policy changes are MFA-protected, versioned, and invalidate every outstanding approval.

### Controlled repair sequence
1. In Superadmin → Notification delivery → Recovery cycle integrity, request a manual dry-run and wait for a successful run.
2. Confirm that the dry-run has at least one missing or drifted projection. Orphans and identity collisions are not included in the automatic repair count and remain manual-review items.
3. Configure the policy to `mode=apply` and `apply_enabled=true` through the MFA-protected Superadmin policy editor. This increments the policy version and invalidates older approvals.
4. Request a repair approval against the exact successful dry-run run ID. The request stores a fingerprint of the stable findings snapshot, the expected repair count, the requester, policy version and expiry.
5. A distinct platform operator approves the request with recent MFA and a reason (unless the policy explicitly disables two-person approval).
6. The scheduler still requires `ONCALL_RECOVERY_CYCLE_RECONCILE_ALLOW_APPLY=true` in its environment. Without it, execution remains dry-run.
7. Before applying, the scheduler performs a fresh dry-run and compares its findings fingerprint and repair count to the approved snapshot. A mismatch invalidates the approval and blocks apply.
8. The apply worker repeats the fingerprint comparison inside its repair transaction immediately before commit. If the source findings changed during the preflight/apply gap, the transaction rolls back.
9. The P142 worker independently requires the approval request ID and environment gate, locks the approval and policy rows, and rechecks expiry, active pointer, policy version, fingerprint and repair count before commit. Direct `--apply` invocation without these values is rejected.
10. A successful apply consumes the approval. The approval record and operations audit remain retained.
11. Return policy to `mode=dry_run` and `apply_enabled=false` through Superadmin after the approved repair window. This increments policy version and invalidates outstanding requests.

The environment gate is intentionally default-off. The scheduler never applies without an approved request, matching dry-run fingerprint, matching expected repair count, current policy version, database policy gates and the environment gate.

### Approval lifecycle
- `pending`: created from a successful dry-run; can be approved, rejected or cancelled by the requester (cancel only).
- `approved`: distinct approver decision accepted; can be consumed after successful apply, or invalidated/expired.
- `rejected`, `cancelled`, `expired`, `stale`, `consumed`: terminal states.
- A policy version change invalidates pending and approved requests.
- Approval evidence (dry-run ID, fingerprint, expected count, requester, policy version, request note and timestamps) is immutable. Only guarded status/decision fields may transition.

## Manual run request
In Superadmin → Notification delivery → Recovery cycle integrity, an authorized operator can request a manual dry-run. It requires recent MFA and `platform.notifications.delivery.manage`. The request is queued in the policy row; the next scheduler invocation consumes it and records the requesting operator in run metadata. The API does not execute a database worker inside the web process.

## Health interpretation
- `healthy`: no missing, drifted, orphaned or colliding projections.
- `warning`: issue count reaches the configured warning threshold.
- `critical`: any cycle identity collision or issue count reaches the critical threshold.
- `failed`: scheduler or P142 worker failed.
- `stale`: a prior running record exceeded the stale-run threshold.
- `disabled`: policy has disabled scheduling.

The Superadmin endpoint exposes the policy, recent scheduled runs, last successful run, and the existing P142 reconciliation event history. The monitoring surface includes MFA-protected policy, approval and decision controls; actual apply remains scheduler-only and requires the P144 approval gates.

## Operational checks
1. Apply migration 114 after migrations 1–113.
2. Confirm the singleton policy row exists and remains in dry-run mode.
3. Register the scheduler command with a five-minute cadence.
4. Confirm one successful run and a subsequent interval skip in the run history.
5. Test stale-run recovery in a non-production database.
6. Test manual dry-run request and confirm its actor is recorded.
7. Test the apply gate in a disposable database before enabling production apply.
8. Review warning/critical health thresholds against expected incident volume.

This runbook does not claim that PostgreSQL, cron, systemd, Kubernetes or production scheduling has been executed in this development environment.

## P145 post-apply verification and repair outcome assurance

Every successful approved apply is followed by a separate read-only invocation of the P142 reconciliation worker. The scheduler records this as a distinct dry-run in `identity.notification_oncall_cycle_reconciliation_runs` and writes one immutable result to `identity.notification_oncall_cycle_reconciliation_repair_outcomes`, keyed by the apply run ID.

A result is `verified` only when all of the following are true:

- The apply worker's repaired count exactly matches the approved repair count.
- The post-apply dry-run reports zero missing and zero drifted projections.
- The post-apply dry-run reports zero orphan projections and zero cycle identity collisions.
- The post-apply verification worker completed successfully.

A successful post-check with any count mismatch or residual finding is `partial`. A failed post-check is `failed`. Both outcomes are elevated to critical operational health and remain visible in Superadmin. The apply approval is consumed after the apply transaction succeeds even if post-apply verification is partial or fails; the system does not silently repeat an apply.

### Operator recovery for partial or failed outcomes

The Superadmin cycle integrity panel lists recent repair outcomes, including apply and verification run IDs, approved/repaired counts, residual discrepancy classes, fingerprints and error code. An operator with recent MFA and `platform.notifications.delivery.manage` may record one of three append-only review actions:

- `acknowledge`: record that the result has been reviewed.
- `request_followup_dry_run`: queue a read-only follow-up run for the scheduler. This does not approve or execute an apply.
- `manual_repair_required`: record that the remaining discrepancy needs separately controlled manual investigation.

Each review requires a reason of at least eight characters and is retained in the repair review ledger and platform operations audit. Verified outcomes cannot be sent through the recovery review endpoint. Repair outcomes and reviews are immutable; corrective work is represented by new runs and new review records rather than editing prior evidence.

### Operational SQL visibility

```sql
SELECT apply_run_id, approval_request_id, verification_run_id, outcome,
       approved_repair_count, repaired_count,
       residual_missing_count, residual_drifted_count,
       residual_orphan_count, residual_identity_collision_count,
       error_code, verified_at
FROM identity.notification_oncall_cycle_reconciliation_repair_outcomes
ORDER BY verified_at DESC
LIMIT 50;
```

Do not mark an outcome verified manually. Do not directly update or delete repair outcome/review rows. Apply remains approval-gated under P144; P145 post-apply verification is read-only and cannot trigger another apply.
