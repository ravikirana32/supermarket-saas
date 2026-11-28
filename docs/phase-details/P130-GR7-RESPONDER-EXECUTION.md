# P130 — GR-07 Incident Responder Coverage and Escalation Execution

## Objective
Make P129's internal worker-health escalation policy operational by advancing incidents through eligible responders, enforcing a deadline for each responder, retaining rejection and uncovered evidence, and preventing repeat assignment to the same responder.

## Delivered
- Added migration `202611260102-gr07-notification-oncall-responder-execution.sql`.
- Added a dedicated platform-wide responder schedule table because worker-health incidents are platform-wide and do not carry a tenant ID; tenant-scoped alert schedules cannot safely determine platform incident coverage.
- Added overlap prevention for each responder schedule, schedule management APIs, and Superadmin schedule management.
- Added `requireOnCallSchedule` per severity policy (default `false` for backward compatibility). When enabled, automatic primary assignment and escalation only use responders with an active platform schedule window.
- Persisted attempted responder IDs, responder level, per-responder acknowledgement deadline, uncovered timestamp and rejection timestamp.
- Extended the append-only incident event vocabulary with `rejected` and `uncovered`; added a unique `(finding_id,event_key)` idempotency index for keyed worker events.
- Reworked the health incident escalation worker to process due incidents with `FOR UPDATE SKIP LOCKED`, revalidate active platform users and `platform.notifications.delivery.manage`, skip previously attempted responders, and progress through backup → configured escalation list → primary.
- Each successful escalation assigns the next eligible responder and sets a new acknowledgement deadline from the policy interval.
- If the responder ladder is exhausted, the worker marks the incident uncovered, clears the due timestamp and appends an idempotent uncovered event. It does not silently recycle a responder.
- Manual recovery assignment now records the assigned responder as attempted, starts a fresh acknowledgement deadline, and clears uncovered state.
- Added an MFA- and permission-protected rejection endpoint. Only the current incident owner can reject; rejection records a reason and makes the incident immediately eligible for the next escalation pass.
- Exposed responder level, attempted responder IDs, next acknowledgement deadline and uncovered timestamp in incident history.
- Added Superadmin visibility and a `Reject / escalate` action.
- Customer notification dispatch remains out of scope; this worker reports `dispatches: 0`.

## Routing semantics
1. Existing incident owner is treated as already attempted.
2. Candidate order is backup, configured escalation users, then primary; duplicate IDs are collapsed.
3. Candidates must be active platform users with a platform role whose role grants `platform.notifications.delivery.manage`. The same eligibility rule is enforced when validating configured primary/backup/escalation users, initial primary auto-assignment, and manual assignment. If `requireOnCallSchedule` is enabled for a severity, the responder must also have a currently active platform-wide responder schedule.
4. A responder rejection is accepted only from the current owner and includes a reason of at least eight characters.
5. Each assigned responder receives an acknowledgement deadline equal to the configured escalation interval.
6. Exhaustion is an explicit uncovered state for manual recovery; no customer notification or operator message is dispatched by this worker.

## Verification
- P130 responder execution contract: 18/18 source assertions PASS.
- P130 source integration verifier: run after documentation is added.
- P114–P129 regression suite retained and to be rerun in the phase verification pass.
- PostgreSQL migration apply/rollback, concurrent-worker race tests, live permission/role fixtures, endpoint MFA/ownership tests, full dependency-backed builds and browser E2E remain final local validation items.

## Gap status
No global gap status promotion is made in P130. GAP-108 remains PARTIAL. Master gap counts remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED until evidence supports a formal status change.
