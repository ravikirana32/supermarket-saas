# On-call worker health incident runbook

## Required migrations
Apply migrations 098, 099 and 100 in order. Migration 100 extends the worker health finding lifecycle and adds incident event history.

## Scheduler configuration
- Run `notification-oncall-health-monitor-worker.mjs` on the existing health-monitor cadence.
- Run `pnpm --dir backend/api notifications:oncall-health-incident-escalation-worker` on a one-minute cadence.
- Set `ONCALL_HEALTH_ACK_SLA_MINUTES` between 5 and 1440 (default 15).
- Set `ONCALL_HEALTH_ESCALATION_BATCH_SIZE` between 1 and 100 (default 25).

The escalation worker only changes internal incident state and appends history. It does not create customer notification outbox records or send customer messages.

## Incident workflow
1. The health monitor opens one active incident per worker when a health finding is detected.
2. The acknowledgement due time is set once when the incident is created; subsequent monitor runs do not reset the SLA.
3. An authorized operator acknowledges the incident with a note (recent MFA and `platform.notifications.delivery.manage` required).
4. An authorized operator can assign an active platform user as incident owner, with a reason.
5. The escalation worker moves overdue, unacknowledged critical incidents from `open` to `escalated` using row locks and `SKIP LOCKED`.
6. Operators can explicitly resolve an active incident with a resolution note. Automatic health recovery also resolves active incidents and records a system timeline event.
7. If the worker becomes unhealthy after resolution, a new incident can be opened.

## Troubleshooting
- If an incident is not escalated, verify migration 100 is applied, the escalation scheduler is running, `acknowledgement_due_at` is in the past and status remains `open`.
- If an incident cannot be assigned, verify the owner UUID belongs to an active platform user.
- If API mutations return 403/401, verify platform permission and recent MFA.
- If an incident is unexpectedly resolved, inspect the health heartbeat and the `resolved` timeline event metadata; the monitor resolves incidents only after classifying the worker as healthy.

## Validation still required
Run migration apply/rollback, live scheduler and concurrent escalation tests, API permission/MFA/audit tests, and Superadmin browser E2E against a non-production environment before production rollout.

## P133 recovery ownership transfer and stale claims

Recovery coordination ownership is distinct from the on-call responder owner. The current recovery owner may transfer the claim to another active platform operator who has `platform.notifications.delivery.manage`; the transfer requires recent MFA, a reason, and creates both an append-only incident event and platform audit event. A transfer resets the claim timestamp so the receiving operator receives a fresh recovery window.

Severity-specific recovery policies are stored in `identity.notification_oncall_recovery_policies`. Defaults are warning: 30-minute warning / 60-minute stale; critical: 10-minute warning / 20-minute stale. The stale threshold must be greater than the warning threshold. Platform operators with recent MFA and the manage permission can update these bounded thresholds. The queue reports claim age, warning state and stale state.

A different eligible platform operator may reclaim a claim only after the configured stale threshold has elapsed according to the database clock. The reclaim action locks the finding row, replaces recovery ownership, refreshes the claim timestamp, and records previous/new owners in the append-only incident timeline and platform audit log. Before the threshold, the API returns `RECOVERY_CLAIM_NOT_STALE`. A stale claim is not silently reassigned by a background worker; an operator must explicitly reclaim it.

The recovery analytics endpoint reports unclaimed items, warning claims, stale claims, average claim-to-completion duration and per-owner active/completed workload. Recovery completion remains separate from incident resolution. No customer notification dispatch is introduced.
