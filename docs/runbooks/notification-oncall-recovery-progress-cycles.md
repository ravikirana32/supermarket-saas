# Runbook — Recovery Progress Cycles (P140)

## Purpose
Use durable recovery progress cycle IDs to inspect a single remediation lifecycle without mixing events from later progress attempts on the same incident finding.

## Lifecycle
1. An operator records a remediation progress update. The API rotates `recovery_progress_cycle_id` on the finding.
2. The immutable `recovery_progress_updated` event inherits that cycle ID through the database trigger.
3. Progress overdue monitoring, escalation, acknowledgement, rejection, takeover and closure events inherit the current cycle ID automatically.
4. A later explicit progress update rotates the ID again. Earlier cycle events remain attached to their original UUID.

Acknowledgement, transfer and manual takeover continue the current cycle. They do not start a new cycle until a fresh progress update is recorded.

## Superadmin investigation
- Open Notification Delivery → On-call / recovery progress effectiveness.
- Review the cycle ID in Recent progress escalation event history.
- Select **Open cycle** to inspect all events for that cycle in chronological order, including actor, note and metadata.
- Use the event-history API `cycleId` filter for bounded paginated retrieval.
- Use the cycle detail API for a complete chronological drill-down.

## Analytics
- Effectiveness cohorts group by `recovery_progress_cycle_id` and finding ID.
- Overdue-to-escalation and escalation-to-acknowledgement P50/P95 pair events within one cycle only.
- Operator counts include distinct cycles touched.
- Incomplete pairs are excluded from duration percentiles.
- Legacy events are deterministically backfilled using ordered `recovery_progress_updated` boundaries. The grouping is reproducible, but it cannot reconstruct missing historic boundaries that the prior schema never stored.

## Migration and operations
- Migration: `202611260111-gr07-notification-oncall-recovery-progress-cycle-identity.sql`.
- Apply through the normal ordered migration runner; do not manually update event cycle IDs after migration.
- Before production rollout, test the migration against a recent production-like snapshot and inspect the number of legacy events/finding cycles assigned.
- Verify the cycle ID on a finding, then confirm new overdue/escalation events inherit the same ID.
- Record a new progress update and confirm a new UUID is assigned while previous events retain the old UUID.

## Safety
- Cycle history is read-only and append-only.
- Existing write APIs retain MFA and platform management permission requirements.
- No customer notification dispatch is performed by cycle tracking or analytics.
- Do not equate progress acknowledgement, recovery completion, closure verification and incident resolution; they remain distinct states.
