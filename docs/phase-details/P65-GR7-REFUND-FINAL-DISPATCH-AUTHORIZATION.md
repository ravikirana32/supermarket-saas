# P65 — GR-07 / GAP-102: final refund dispatch authorization

## Objective
Prevent a claimed retry worker from sending a refund after its child refund intent or retry job has become terminal while the worker was waiting to call the provider.

## Implementation
- Added `canDispatchClaimedRefundRetry` as the shared pure eligibility contract.
- Added `authorizeDispatch` to the refund retry dispatch worker. Immediately before provider adapter invocation it opens a tenant transaction, locks the child refund intent first and retry job second, and verifies job state `dispatching`, intent state `pending`, and a live lease.
- If the child intent is no longer pending while the job is still dispatching, the worker transitions the job to `cancelled`, clears its lease, stores a diagnostic, appends `dispatch_cancelled_terminal`, and skips the provider call.
- Other stale/non-authorized claims append `dispatch_suppressed_stale` and skip the provider call.
- No provider request, refund confirmation, financial journal, or database migration is added by the authorization gate.

## Concurrency boundary
The gate closes the stale-claim window up to the final authorization transaction. It deliberately does not hold database locks across external network I/O. A callback can still race after the gate commits; stable provider idempotency keys, provider-side idempotency, callback replay controls, and reconciliation remain required.

## Validation
- Node v22 TypeScript syntax checks: PASS for worker, contract and contract test.
- Static integration assertions: recorded in `P65-ZIP-VERIFICATION.txt`.
- Vitest not run because project dependencies are not installed in the supplied cumulative archive.
- PostgreSQL/RLS/rollback/concurrency and provider sandbox/API/E2E tests not run.

## Gap status
GAP-102 remains PARTIAL. Provider-specific certification and deployed runtime acceptance remain outstanding. Register counts unchanged: 194 unique gaps — 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.
