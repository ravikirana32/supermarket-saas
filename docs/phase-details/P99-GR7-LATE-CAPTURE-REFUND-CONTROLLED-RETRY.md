# P99 — GR-07 Late-Capture Refund Controlled Retry

## Scope
- Operator-led recovery for definitively failed or rejected late-capture refund dispatches.
- Recent-MFA and `billing.late_capture_refund.retry` permission gates.
- Immutable tenant-scoped retry authorization history with actor, reason, retry number, previous provider reference and idempotency identity.
- Fresh provider idempotency key for each authorized retry; existing dispatch aggregate is reused so callback lookup and reconciliation remain compatible.
- Bounded maximum of ten dispatch attempts. Unknown/submitted/dispatching states cannot be retried.
- POS operator action with mandatory recovery reason and explicit queued/not-confirmed messaging.

## Operational sequence
1. Apply migration 083 after migrations 080–082.
2. Ensure the dispatch status is definitively `failed` or `rejected`; reconcile `outcome_unknown` first.
3. An authorized operator with recent MFA submits a reason and idempotency key.
4. The API locks the dispatch and obligation, appends immutable retry evidence, resets the obligation to `refund_due`, and queues the dispatch with a fresh idempotency key.
5. The existing dispatch worker submits the request. Only the signed P97 callback can confirm/fail the result.

## Safety
- No retry from unknown or merely submitted outcomes.
- No bill, tender, stock or sales journal mutation.
- No financial settlement inferred from dispatch acceptance.
- Prior callback, dispatch and retry records are retained.

## Validation boundary
Source/contract checks are included. PostgreSQL migration/RLS, MFA integration, provider sandbox and full POS/finance E2E remain final local validation.
