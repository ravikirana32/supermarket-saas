# Runbook — Stalled Recovery Progress Escalation

1. Inspect the Superadmin stalled recovery progress queue and prioritize critical incidents.
2. Confirm the progress deadline and current escalation level.
3. Level owner reviews the incident and either acknowledges with a concrete remediation plan or rejects with a reason.
4. Acknowledgement transfers recovery ownership to the accepting operator and restarts the configured progress SLA. Rejection or missed acknowledgement advances to the next level.
5. If level two is exhausted, an authorized platform operator must manually recover ownership and record the action.
6. Do not resolve the incident solely because escalation was acknowledged or recovery work was completed. Complete the existing closure verification and incident resolution steps independently.
7. Refresh the queue and timeline; retain audit evidence for every decision.

The worker performs internal workflow updates only and sends no customer/operator notification.

## P139 — effectiveness reporting and event history

Apply migration `202611260110-gr07-notification-oncall-recovery-progress-analytics.sql` after migration 109. Superadmin Notification Delivery Operations now loads a 30-day effectiveness view and recent immutable progress-escalation events. The read API accepts `fromDate` and `toDate` in `YYYY-MM-DD` format with a maximum inclusive span of 366 days. It reports severity aggregates, event outcomes, operator activity and elapsed-time P50/P95 metrics. Missing event pairs are excluded from duration samples.

Important metric limitation: the event model does not yet persist one universal progress-cycle ID on every event. Duration statistics therefore use the earliest matching event pair per finding inside the selected range, not exact cycle-paired cohorts. Treat operator aggregates as workflow activity, not employee performance ratings. Event history supports `findingId`, an allow-listed `eventType`, and page/pageSize bounded to 100 rows. The API is read-only and requires `platform.notifications.delivery.read`; incident event rows remain append-only.

Verify with `pnpm test:notification-oncall-p139-recovery-progress-analytics` and `pnpm verify:p139-oncall-recovery-progress-analytics`. Do not infer live database or production scheduler success from source-level probes.
