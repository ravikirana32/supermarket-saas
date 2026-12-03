# P306 — Workload-Balanced Multi-Driver Dispatch

## Source implementation
- Added a bounded dispatch planner for queued, assigned and failed deliveries with validated GPS coordinates.
- The planner balances proposed stops against each driver's existing active-delivery workload, honors configured availability windows, then orders each driver's route using the existing nearest-neighbour great-circle preview.
- Added an explicit apply endpoint that revalidates every delivery state, active driver membership and schedule availability before applying the full assignment batch in one tenant transaction. Stale/invalid plans fail without partial assignment.
- Added a Store Admin preview/confirmation workspace. It does not claim traffic-aware routing or live ETA optimization.

## Acceptance boundaries
- GAP-194 advances OPEN → PARTIAL. Traffic-aware optimization, dynamic reassignment monitoring and automated shift-calendar orchestration remain.
- PostgreSQL transaction/concurrency, typecheck/build, automated tests and browser acceptance remain owner-deferred.
