# P68 — GR-07 GAP-102: Refund retry operator recovery visibility

## Objective
Expose enough trustworthy state in the existing refund retry list API for operators to distinguish scheduled work, active dispatch, ambiguous provider outcomes, definitive dispatch failures, and exhausted attempts—without introducing an unsafe resend action.

## Implementation
`listRefundRetryJobs` now joins each retry job to its child refund intent and returns dispatch-attempt details (`dispatch_attempts`, `maxDispatchAttempts`, `remainingDispatchAttempts`, `exhausted`), last dispatch error, provider reference, lease and dispatch timestamps, child refund status, provider code, amount and currency. It also returns the latest append-only dispatch event type and timestamp using the actual `occurred_at` column.

A shared `refundRetryOperatorRecoveryState` projection produces one of these operator hints:
- `wait_for_schedule` — scheduled and pending.
- `monitor_dispatch` — ready or currently dispatching.
- `reconcile_provider_outcome` — ambiguous provider outcome; read-only provider reconciliation is required.
- `review_dispatch_failure` — definitive dispatch failure; review evidence before any permitted requeue.
- `manual_recovery_required` — attempt ceiling reached while the child refund remains pending.
- `no_action` — submitted/cancelled non-exhausted job or terminal child refund intent.

The projection is informational only. It does not requeue, dispatch, confirm or fail a refund. Existing tenant scoping is retained; no migration was needed.

## Acceptance evidence
- TypeScript syntax: PASS.
- Runtime projection probe: 9/9 PASS.
- Static schema/integration checks: PASS.
- Vitest and PostgreSQL/API/provider E2E were not run because dependencies and live infrastructure/provider credentials are not present in the supplied baseline.

## Status
GAP-102 remains PARTIAL pending deployed PostgreSQL/RLS/API/concurrency acceptance and provider-specific certification.
