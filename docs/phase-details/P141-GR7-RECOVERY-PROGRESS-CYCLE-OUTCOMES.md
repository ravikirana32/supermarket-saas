# P141 — GR-07 Recovery Progress Cycle Outcomes and Closure Analytics

## Objective
Provide durable, cycle-level outcomes for recovery progress work so recovery completion, verified closure, exhaustion and reopened remediation attempts can be reported separately.

## Delivered
- Added `identity.notification_oncall_recovery_progress_cycles`, keyed by the durable P140 cycle UUID.
- Stored severity, cycle start/last-event timestamps, event count, outcome and outcome timestamps.
- Added the `recovery_completed` event to the progress-cycle identity contract. New completion events inherit the finding's current cycle ID.
- Backfilled historical completion events to the latest preceding progress cycle where possible, falling back to the finding's current cycle and finally a deterministic generated identity for incomplete legacy history.
- Backfilled cycle outcome rows from immutable incident events.
- Added an AFTER INSERT trigger that updates the outcome ledger only for successfully inserted events; `ON CONFLICT DO NOTHING` retries do not increment counts.
- Recovery completion marks a cycle `recovered`; verified closure marks it `verified`; progress escalation exhaustion marks it `exhausted`.
- A subsequent progress update marks the latest earlier completed-but-unverified cycle `reopened`, while verified cycles remain terminal.
- Added severity and finding/time indexes.
- Added permission-protected cycle outcome analytics: counts for all five outcomes, severity recovery/verified-closure rates, recovery and verified-closure P50/P95 durations, and operator activity.
- Extended cycle drill-down with outcome and outcome timestamps.
- Added Superadmin outcome, severity cohort, duration and operator reporting.
- Added deterministic contract tests for outcome precedence, duration percentiles and invalid data rejection.

## Outcome semantics
- `in_progress`: no terminal recovery outcome has been recorded.
- `recovered`: the recovery owner recorded remediation completion; this is not yet verified closure.
- `verified`: an authorized operator verified closure; this is the strongest completion state.
- `exhausted`: progress escalation reached its terminal exhaustion state without a recovery completion event.
- `reopened`: a later progress cycle began after a previous cycle was marked recovered but before it was verified.

The outcome ledger is derived from immutable incident events. It does not replace the incident status or the separate recovery-completion and closure-verification actions.

## API
- `GET /platform/notifications/on-call-recovery-progress-cycle-outcomes?from=YYYY-MM-DD&to=YYYY-MM-DD`
  - Requires `platform.notifications.delivery.read`.
  - Uses the existing bounded analytics date-range validator.
  - Returns overall outcome counts, severity cohorts, recovery/verified-closure duration percentiles and operator activity.
- `GET /platform/notifications/on-call-recovery-progress-cycles/:cycleId`
  - Now includes outcome, cycle start, recovery, verification, exhaustion and reopen timestamps.

## Verification
- P141 outcome contract probe: 12/12 PASS.
- P140 cycle verification and its P114–P139 regression chain: PASS.
- P141 source integration verifier: 13/13 PASS.
- TypeScript/TSX transpilation, Node syntax, package JSON, release preflight, docs, manifests and archive integrity results are recorded in `P141-VERIFICATION-REPORT.md`.

## Not run — final local validation
- PostgreSQL migration 112 apply/rollback.
- Backfill review against production-like legacy incident events, especially completed events with missing P140 cycle identity.
- Trigger behavior under concurrent event inserts and idempotent conflict retries.
- Outcome ledger consistency reconciliation against source event history.
- Exact cycle duration query plans at representative volume.
- Full dependency-backed API/Superadmin builds, browser E2E and production operator acceptance.

No live database, full-build, browser or production success is claimed by source checks.

## Gap status
- No global gap promotion.
- Global register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.
- GAP-108 remains PARTIAL.
