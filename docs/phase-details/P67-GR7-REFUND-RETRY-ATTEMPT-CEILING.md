# P67 — GR-07 / GAP-102 bounded provider dispatch attempts

## Problem

`refund_retry_jobs.dispatch_attempts` is constrained to 0–10 by the existing schema, but the worker did not enforce the upper bound before claiming a ready job. An operator could also requeue a definitive dispatch failure after the ceiling had been reached.

## Implementation

- Added `MAX_REFUND_PROVIDER_DISPATCH_ATTEMPTS = 10` and `canClaimRefundRetryDispatch` to the shared recovery contract.
- The worker cancels exhausted ready jobs before claiming, clears any lease, records a bounded diagnostic, and appends `dispatch_attempt_limit_reached` evidence.
- The claim query explicitly selects only jobs with `dispatch_attempts < 10`.
- The operator requeue service locks the retry job and rejects requeue at or above the same ceiling.
- The child refund intent is not marked failed or confirmed by exhaustion. Manual provider reconciliation remains necessary where the provider outcome is ambiguous.

## Safety properties

- No 11th provider dispatch can be claimed through this worker.
- Exhausted jobs cannot be requeued through the governed operator path.
- Existing database constraint remains a final integrity backstop.
- No provider outcome or financial refund status is fabricated.

## Validation boundaries

Node syntax and static integration checks are recorded in `P67-ZIP-VERIFICATION.txt`. Vitest, PostgreSQL/RLS/rollback/concurrency and provider/API E2E were not run because the supplied cumulative archive has no installed dependencies or configured provider environment.

## Gap status

GAP-102 remains PARTIAL pending provider-specific certification and deployed runtime acceptance.
