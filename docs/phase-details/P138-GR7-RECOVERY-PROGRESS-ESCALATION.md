# P138 — GR-07 Recovery Progress Breach Escalation

## Objective
Escalate stalled remediation progress independently from the original recovery-breach escalation. Escalation ownership is separate from recovery ownership until an authorized escalation owner explicitly acknowledges and accepts the stalled recovery handoff.

## Policy
Each warning/critical recovery policy has level-one and level-two progress escalation delays and acknowledgement SLAs. The worker uses database time. Level one and level two recipients reuse the configured platform escalation owners, but progress escalation state is stored independently.

## Lifecycle
- The progress monitor marks a remediation cycle overdue.
- P138 worker escalates to level one, then level two after rejection or acknowledgement timeout.
- An authorized active owner can acknowledge or reject with recent MFA and a reason.
- Acknowledgement explicitly transfers recovery ownership to the acknowledging operator, resets the progress deadline and records the prior/new owner in the immutable incident timeline and platform audit.
- Rejection or acknowledgement timeout advances to the next level. Exhausting level two creates a terminal exhausted state for manual platform recovery.
- A new remediation progress update resets the progress escalation cycle, while prior events remain in the timeline.

## Safety
The worker uses `FOR UPDATE SKIP LOCKED`, stable event keys, active-user and `platform.notifications.delivery.manage` checks. It does not dispatch customer or operator notifications. Recovery completion, closure verification and incident resolution remain separate lifecycle states.

## Local validation still required
Apply/rollback migration 109 against PostgreSQL; test concurrent worker runs, acknowledgement/rejection races, timeout boundaries, owner transfer and the complete recovery workflow with real MFA/permissions; run full API/Superadmin builds and browser E2E.
