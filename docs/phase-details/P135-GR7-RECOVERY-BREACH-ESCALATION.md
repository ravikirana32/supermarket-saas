# P135 — GR-07 Recovery Breach Escalation and Resolution Governance

## Objective
Escalate recovery SLA breaches to configured platform operators while preserving the distinction between breach review, escalation acknowledgement, recovery completion and incident resolution.

## Delivered
- Severity-specific, two-level escalation policies with independent level-one and level-two operators and bounded delays.
- Separate escalation owner and state on the incident finding; on-call responder and recovery owner fields are not overwritten.
- Worker uses PostgreSQL time, row locks and `SKIP LOCKED`; configured operators must be active and hold `platform.notifications.delivery.manage`.
- Stable event keys prevent duplicate escalation events for the same SLA basis and level.
- Escalation owner can acknowledge or reject with a reason. Rejection makes the next level eligible on the next worker run; acknowledgement is retained as a decision, not incident resolution.
- MFA-protected policy updates, audit events and read APIs for escalation policies and queue.
- No customer notification dispatch is performed.

## Operations
- Configure both levels for each severity and enable the policy only after confirming operator eligibility.
- Run `pnpm notifications:oncall-recovery-breach-escalation-worker` on a controlled schedule.
- Inspect `GET /platform/notifications/on-call-recovery-breach-escalations`.
- Escalation owner submits `acknowledge` or `reject` through the decision endpoint with a reason.

## Validation boundary
Source contracts, historical regression probes, syntax and package checks are static/source-level evidence. PostgreSQL apply/rollback, real role/permission tests, concurrent worker tests, live MFA/API tests, full builds and browser E2E remain final local validation tasks.
