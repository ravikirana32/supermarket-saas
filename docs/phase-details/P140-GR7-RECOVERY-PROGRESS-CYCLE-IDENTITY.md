# P140 — GR-07 Recovery Progress Cycle Identity and Cohort Analytics

## Objective
Give each remediation-progress lifecycle a durable UUID so overdue, escalation, acknowledgement, rejection, reassignment and closure events can be paired within the correct cycle rather than combined across all history for one finding.

## Delivered
- Added `recovery_progress_cycle_id` to worker-health findings and incident events.
- Added a deterministic legacy backfill. Historical `recovery_progress_updated` events begin a new cycle; following lifecycle events are assigned to that cycle until the next progress update. Earlier events are retained in a legacy cycle.
- Added a `BEFORE INSERT` trigger that copies the finding's current cycle ID to new progress lifecycle events. If an older active finding has no cycle yet, the trigger creates one on the finding and event.
- Explicit remediation progress updates rotate the finding to a new UUID before appending the progress event.
- Added cycle-required validation for the progress event vocabulary and partial indexes for cycle event drill-down and finding lookup.
- Reworked P139 effectiveness analytics to aggregate by `(cycle_id, finding_id)`, providing exact per-cycle cohort pairing for overdue-to-escalation and escalation-to-acknowledgement P50/P95.
- Added cycle-aware operator cohort counts, event-history filtering by cycle UUID, and a permission-protected chronological cycle drill-down endpoint.
- Superadmin event history now shows cycle IDs and provides an **Open cycle** action with full event chronology and metadata.
- Added pure cycle grouping/summarization contract tests and root/API verification commands.

## Cycle semantics
- A cycle begins when an operator explicitly records new remediation progress.
- The event trigger binds all subsequent progress lifecycle events to the current cycle on the finding.
- A new explicit progress update rotates the cycle ID; historical event rows are never rewritten by normal application actions.
- Acknowledgement, handoff and manual takeover continue the active remediation cycle; they do not create a new cycle by themselves.
- Legacy event history is grouped deterministically using each finding's ordered progress-update events. This makes historical grouping reproducible, but cannot infer distinctions that were never represented in the old event stream.

## Security and operational boundaries
- Read APIs require `platform.notifications.delivery.read`.
- Cycle IDs are UUID-validated before filtering or drill-down.
- Existing MFA and management controls for progress mutations remain unchanged.
- No customer or operator notification dispatch was added.
- Incident resolution remains distinct from recovery completion and closure verification.

## Verification
- P140 cycle contract: 12/12 PASS.
- P139 analytics contract: 14/14 PASS.
- P114–P139 historical regression wrapper: PASS.
- P140 source integration: 13/13 PASS.
- API routes and Superadmin TSX transpilation: PASS.
- Node syntax checks: PASS.
- Static release preflight: 107 ordered transactional migrations PASS.
- Documentation check and archive integrity are recorded in `P140-VERIFICATION-REPORT.md`.

## Not run — final local validation
- PostgreSQL migration 111 apply/rollback and legacy-data backfill on a production-like snapshot.
- Trigger behavior under concurrent progress updates and worker event inserts.
- Exact cycle-level SQL analytics against representative production-sized data and query plans.
- Full dependency-backed API/Superadmin builds, browser E2E and live permission acceptance.

No live database, full-build, browser or production success is claimed by source-level checks.

## Gap status
- No global gap status promotion.
- Register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.
- GAP-108 remains PARTIAL.
