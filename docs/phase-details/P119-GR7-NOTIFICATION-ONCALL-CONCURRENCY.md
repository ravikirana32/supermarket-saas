# P119 — GR-07 Notification On-call Concurrent Capacity Assignment Protection

## Objective

Prevent the automatic shift-handover worker and acknowledgement-timeout re-escalation worker from concurrently consuming the same apparent free operator capacity based on overlapping aggregate workload snapshots.

## Implementation

- Both worker paths acquire the same PostgreSQL transaction-scoped advisory lock, keyed by tenant ID and team-role ID.
- The lock is acquired before the capacity candidate query and its aggregate open-alert workload count.
- The lock is shared across the two worker paths, so they serialize capacity-consuming decisions for the same tenant/team even when they are processing different alert workflows.
- Different tenants and different teams use independent lock keys.
- Existing row locks, `SKIP LOCKED` batching, active-role/permission checks, capacity eligibility, deterministic candidate ordering, idempotent evidence, and manual-assignment protection remain in place.
- The lock is transaction-scoped and is automatically released on commit or rollback.

## Safety boundaries

- This protects capacity decisions made through these two workers. Any future process that assigns on-call alert ownership while consuming the same capacity policy must use the same lock-key contract.
- Advisory locking does not replace tenant RLS, workflow/receipt row locks, unique constraints, or idempotency keys.
- A PostgreSQL probe is provided to verify lock exclusion, transaction release and independent team scopes. It requires a real PostgreSQL connection and test UUIDs.
- Source integration checks do not establish runtime concurrency success. PostgreSQL execution, multi-worker stress, forced-RLS/cross-tenant checks and operator E2E remain final local validation gates.

## Verification commands

```bash
npm --prefix backend/api run verify:p119-oncall-capacity-concurrency
npm --prefix backend/api run test:notification-oncall-capacity-lock-postgres
```

The PostgreSQL probe requires `DATABASE_URL`, `P118_TEST_TENANT_ID` and `P118_TEST_TEAM_ROLE_ID`. The test only acquires advisory locks and does not mutate application tables.

## Gap status

GAP-108 remains PARTIAL. No global gap status promotion is made by P119. Global register counts remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED and 2 DEFERRED.
