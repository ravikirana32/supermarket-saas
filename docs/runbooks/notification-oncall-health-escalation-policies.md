# GR-07 Worker Health Incident Escalation Policies — Operator Runbook

## Purpose
P129 adds severity-specific acknowledgement and escalation policies for the platform's internal on-call worker health incidents. This workflow is independent of customer notification delivery and does not dispatch customer notifications.

## Apply migration
Apply `database/migrations/202611260101-gr07-notification-oncall-escalation-policies.sql` after migration 100. Verify both `warning` and `critical` policy rows exist before enabling the policy worker.

## Policy controls
The Superadmin Notification Delivery Operations > Persistent on-call worker monitoring panel exposes the policy JSON editor. Read access requires `platform.notifications.delivery.read`; updates require recent MFA and `platform.notifications.delivery.manage`.

Each severity policy contains:
- `enabled`: whether automatic escalation is enabled for the severity.
- `acknowledgementSlaMinutes`: 5–1440 minutes.
- `escalationIntervalMinutes`: 5–1440 minutes between escalation levels.
- `maxEscalations`: 0–10 escalation transitions.
- `cooldownMinutes`: 0–10,080 minutes before a repeated finding can open a new incident after resolution.
- `primaryUserId` and `backupUserId`: distinct active platform users. `escalationUserIds`: an ordered list of up to five additional distinct active platform users.

Defaults: warning = 30-minute acknowledgement SLA, 60-minute escalation interval, zero automatic escalations; critical = 15-minute acknowledgement SLA, 15-minute interval, three escalations. Both default to a 30-minute cooldown and no configured responder IDs.

## Runtime scheduling
Schedule the health monitor at the existing cadence:
`pnpm --dir backend/api notifications:oncall-health-monitor`

Schedule the incident escalation worker every minute:
`pnpm --dir backend/api notifications:oncall-health-incident-escalation-worker`

The worker locks due incidents with `FOR UPDATE SKIP LOCKED`. The incident is initially assigned to the primary responder; the first escalation transfers ownership to the backup, followed by the ordered `escalationUserIds` ladder. If a level has no configured responder, the existing owner is retained. The worker stops after `maxEscalations` and records each transition in the append-only incident timeline.

## Cooldown and suppression
When the same worker becomes unhealthy again within the configured cooldown after resolution, the monitor records a `suppressed` timeline event against the prior resolved incident rather than opening a duplicate incident. After cooldown expires, a new incident may be opened and automatically assigned to the configured primary responder.

## Analytics and investigation
Use `GET /platform/notifications/on-call-worker-health-analytics` with optional `fromDate` and `toDate` (`YYYY-MM-DD`) to review incident totals, active/resolved/escalated counts, overdue acknowledgement counts and average acknowledgement/resolution durations. The health endpoint supports `status`, `severity`, `workerName`, `page` and `pageSize` filters.

## Safety and acceptance
- Policy changes are recorded in append-only policy history and platform audit events.
- Incident event history remains append-only.
- Primary and backup responders must be active platform users and must differ.
- Internal health incidents do not create customer notification outbox records.
- Before production rollout, execute migration apply/rollback, API MFA/permission/audit, responder assignment, cooldown, escalation boundary, concurrent `SKIP LOCKED`, RLS/security, full build and browser E2E tests against a dedicated test environment.

The escalation worker batch bound is configured by `ONCALL_HEALTH_ESCALATION_BATCH_SIZE` (1–100; default 25).

## P130 responder execution and uncovered incidents

The health incident escalation worker advances a due incident through the configured responder ladder in this order: backup user, configured escalation users, then primary user. The current incident owner and every previously attempted responder are excluded. A candidate is eligible only when the user is active, has a platform role, and that role grants `platform.notifications.delivery.manage`.

After assignment, the incident stores the responder level and a new acknowledgement deadline using the policy's escalation interval. The current owner may reject the incident through `POST /platform/notifications/on-call-worker-health-findings/:findingId/reject`; the request requires recent MFA, the manage permission, ownership of the incident, and a reason of at least eight characters. Rejection is appended to the incident timeline and makes the next worker pass immediately due.

When no unattempted eligible responder remains, the worker sets `uncovered_at`, clears `responder_ack_due_at`, and appends an idempotent `uncovered` event. This is an operator-recovery state, not a successful assignment. An administrator must review and manually assign an eligible owner or revise policy configuration. The worker does not dispatch customer messages or operator notifications.

Superadmin incident history exposes responder level, attempted responder IDs, the next responder acknowledgement deadline, and uncovered state. Treat all source-level checks as implementation evidence only; validate migration execution, real platform-role permission assignments, concurrent worker behavior, endpoint MFA/ownership checks, and browser workflows against the local PostgreSQL environment before production rollout.


### Platform responder schedules

Worker-health incidents are platform-wide and have no tenant ID, so their schedules are stored separately from tenant-scoped notification alert coverage. Configure a platform responder schedule with an active platform user ID, explicit offset-aware start/end timestamps, and an IANA timezone through `POST /platform/notifications/on-call-health-responder-schedules`. Overlapping enabled windows for the same user are rejected. Schedules can be reviewed through `GET /platform/notifications/on-call-health-responder-schedules` and disabled through the schedule-specific disable endpoint; these changes require recent MFA, the manage permission, and create platform audit events.

Each severity policy includes `requireOnCallSchedule` (default `false` to preserve existing policy behavior). When enabled, both initial primary assignment and subsequent escalation require an active schedule window in addition to active platform-role and `platform.notifications.delivery.manage` eligibility. If no scheduled eligible responder remains, the incident becomes uncovered and requires manual recovery.


## P131 escalation exhaustion and manual recovery

- When the configured maximum escalation count is reached and the responder deadline is due, the escalation worker records an idempotent `uncovered` event with the `uncovered:max-escalations:<limit>` key and clears the responder acknowledgement deadline. This prevents a due incident from remaining silently overdue after the escalation budget is exhausted.
- Manual assignment observes the severity policy's `requireOnCallSchedule` setting. When enabled, the selected active platform responder must also have an enabled schedule covering the current instant.
- Rejection event identity is stable for a responder level and owner, preventing duplicate timeline entries from repeated submissions of the same rejection.
- An uncovered incident requires an operator to assign an eligible responder or resolve the incident; customer notification dispatch remains out of scope for this internal workflow.


## Uncovered incident recovery queue (P132)

When the responder ladder is exhausted, the finding remains active and receives `uncovered_at`. Superadmin lists these findings by severity (critical first) and oldest uncovered time. A platform operator with recent MFA and `platform.notifications.delivery.manage` can claim the recovery work, release their claim, or mark recovery work complete. Recovery ownership is separate from the on-call responder owner. Completing recovery does not automatically resolve the incident: verify worker health and then use the existing incident resolution action. Claim/release/completion actions are recorded in the append-only incident timeline and platform audit log. No customer notification is dispatched by this recovery workflow.

The `recovery_owner_user_id` field identifies the recovery owner responsible for coordinating operator remediation; it is not the same as the assigned responder.

## P134 recovery SLA breach monitoring and review

- Run the platform recovery SLA monitor on a short, bounded cadence (recommended: once per minute) using the process supervisor:
  `pnpm --dir backend/api notifications:oncall-recovery-sla-worker`.
- The worker requires `DATABASE_URL`; use the same restricted platform database role and secret handling as the other GR-07 workers. Do not place connection strings or credentials in process arguments or logs.
- The worker evaluates uncovered, active incidents against the warning/stale thresholds configured in `identity.notification_oncall_recovery_policies`. The age basis is the current recovery claim timestamp, or the uncovered timestamp when no recovery owner is assigned.
- Monitor output contains aggregate counts only. It does not dispatch customer messages or operator notifications; operators use Superadmin's **Recovery SLA breach review** queue.
- Review requires recent MFA and `platform.notifications.delivery.manage`. Enter a concise operational note. Review acknowledges that an operator has examined the breach; it does not complete recovery, release ownership, or resolve the incident.
- Warning, breach and review evidence is append-only in `identity.notification_oncall_worker_health_incident_events`. Event keys are stable within a recovery SLA cycle, preventing duplicate events when the worker is run repeatedly or concurrently.
- A new claim/uncovered timestamp starts a new SLA cycle and clears the prior cycle's review state. The historical events remain available in the incident timeline.
- Alert on worker process failure and monitor the `warnings`, `breached`, and `skipped` counters. Database migration 105 must be applied before enabling the worker.
