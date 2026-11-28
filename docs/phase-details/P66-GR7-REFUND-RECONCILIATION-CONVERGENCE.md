# P66 — GR-07 / GAP-102 provider reconciliation convergence

## Objective
Make provider status reconciliation converge safely with callback-driven refund intent state without converting a provider lookup into financial confirmation.

## Implementation
- Added `refundRetryStatusAfterProviderReconciliation`: `accepted` → `submitted`, `rejected` → `dispatch_failed`, `processing` and `not_found` → `outcome_unknown`.
- Added `canApplyRefundRetryReconciliation`: only an `outcome_unknown` retry job with a `pending` child refund intent may accept the provider snapshot.
- Applied the predicates after the read-only provider lookup and under the existing intent-first/job-second row locks.
- Retained provider-reference conflict rejection and manual-review event evidence.
- No provider request is resent. A `submitted` retry job is not a financially confirmed refund; authenticated callback processing remains responsible for confirmation and journal posting.

## Validation boundary
Node syntax checks and static source assertions were run. Vitest, PostgreSQL/RLS/rollback/concurrency, provider sandbox, and live API/E2E validation were not run because the required dependencies and services are not available in the supplied baseline.

## Gap status
GAP-102 remains PARTIAL. Provider-native SDK/contract certification, deployed integration and runtime acceptance remain outstanding.
