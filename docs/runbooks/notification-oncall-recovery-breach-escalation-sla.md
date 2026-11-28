# Runbook — Recovery Breach Escalation Acknowledgement SLA

## Purpose
Operate the internal recovery-breach escalation workflow. This runbook concerns platform incident ownership only; it does not dispatch customer notifications.

## Policy configuration
For each severity (`warning`, `critical`), configure:
- Level-one and level-two escalation delay from the recovery SLA breach.
- Level-one and level-two acknowledgement SLA in minutes.
- Active platform operator UUID for each escalation level.
- Enabled state and a change reason of at least eight characters.

Policy updates require recent MFA and `platform.notifications.delivery.manage`. Every update stores before/after policy snapshots, actor, timestamp and reason. Policy history is append-only.

## Escalation states
- `pending`: assigned owner must acknowledge before `acknowledgementDueAt` or reject with a reason.
- `acknowledged`: owner has accepted the escalation. The acknowledgement deadline is cleared; this does not mean recovery is complete.
- `rejected`: the worker advances to the next configured level on its next run.
- `unassigned`: no eligible owner was available. Level one waits for its configured acknowledgement window, then level two is attempted.
- `exhausted`: level two was rejected, timed out, or had no eligible owner. An operator must coordinate recovery through the existing recovery queue and incident workflow.

## Worker behavior
- The worker uses PostgreSQL time for due checks.
- It claims findings with `FOR UPDATE SKIP LOCKED` and uses deterministic event keys to prevent duplicate history.
- A pending level-one acknowledgement timeout advances to level two.
- A pending level-two acknowledgement timeout records an overdue event and marks escalation exhausted.
- Level-two rejection or missing eligible owner also marks escalation exhausted.
- An acknowledged escalation is not auto-exhausted; the operator continues remediation and uses the existing recovery completion and incident resolution controls.

## Operator response
1. Open Superadmin → Notification delivery → Recovery breach escalation.
2. Review severity, level, owner, breach age, acknowledgement deadline and exhaustion timestamp.
3. The current assigned owner acknowledges or rejects with an explanatory note.
4. For `unassigned` or `exhausted`, use the recovery ownership queue to claim or transfer remediation to an authorized operator.
5. Complete recovery only after service restoration is verified; resolve the incident separately.
6. Review policy history and escalation analytics during operational review.

## Final local validation
Before production enablement, apply and roll back migration 107 in a disposable PostgreSQL environment; test both acknowledgement deadline boundaries, concurrent worker runs, owner-only decisions, policy history immutability, and terminal exhaustion. Run full API/Superadmin builds and browser E2E.

## P137 — remediation progress, recovery handoff and verified closure

### Progress SLA
- An acknowledged escalation owner must post a remediation progress update before the severity policy's `progress_sla_minutes` deadline.
- Defaults are 30 minutes for critical incidents and 120 minutes for warning incidents. Platform operators can change the value through the escalation policy API; accepted range is 5–20,160 minutes.
- Each progress update appends an immutable progress-history row and incident event, then starts a fresh deadline. The overdue monitor uses PostgreSQL time, `FOR UPDATE SKIP LOCKED`, and an event key containing the breach cycle, escalation level and due timestamp.
- The monitor only records overdue evidence. It does not automatically reject the escalation, close recovery, or send notifications.

### Escalation-to-recovery handoff
- Only the currently acknowledged escalation owner may initiate the handoff.
- The target must be an active platform user with `platform.notifications.delivery.manage`.
- A reason is mandatory. The handoff writes the separate `recovery_owner_user_id`; it does not overwrite the on-call incident owner or escalation owner.
- The action is retained in the append-only incident event timeline and platform audit log.

### Verified recovery closure
- Recovery closure verification is available only after `recovery_completed_at` is set.
- Only the current recovery owner can verify closure; recent MFA and management permission are required.
- Verification requires a substantive evidence note and is recorded in the incident timeline and platform audit log.
- Verification does not change the incident's `status`. Incident resolution remains a separate explicit lifecycle action.

### Worker
Run `npm run notifications:oncall-recovery-progress-worker` on the platform worker schedule. Configure `DATABASE_URL`, optional `DATABASE_SSL=true`, and optional `ONCALL_RECOVERY_PROGRESS_BATCH_SIZE` (1–200, default 50). It emits structured counts and never dispatches customer notifications.
