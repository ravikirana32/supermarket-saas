# P265 — Payment Expiry, Retry and Reconciliation Recovery

## Delivered
- Reworked hosted payment session creation into a serialized, auditable attempt lifecycle.
- Active hosted sessions are replayed. Expired sessions can be renewed against the same still-pending order using a monotonic attempt number and a distinct provider idempotency key.
- Session creation uses a row-locked claim, a 30-second request lease, a 15-second retry cooldown after adapter failure, and strict HTTPS/exact-origin/expiry validation.
- Every attempt is persisted with requesting/ready/failed/expired state, provider session ID, checkout URL, expiry and bounded error code. Legacy P261 sessions remain usable and are adopted on their next renewal.
- Authenticated and guest payment status now includes attempt number, retry-after and last adapter error.
- Web and Expo clients can request a renewed hosted session when the saved session has expired; failed payment attempts remain a new-order flow.
- Added a tenant-scoped pending online payment expiry worker. It releases order stock reservations, marks payment/order failed, expires session attempts and queues a customer notification after the order payment deadline.
- A signed late-success callback after expiry remains accepted as financial evidence but is flagged for refund review; it does not silently restore the closed order or stock.
- Added migration/rollback, CI-wired contract tests, worker run instructions, phase tracker and gap updates.

## Operations
Run a single bounded expiry sweep:
pnpm --dir backend/api run commerce:pending-payment-expiry-worker -- --once

Run continuously under a supervised worker process:
pnpm --dir backend/api run commerce:pending-payment-expiry-worker

Controls:
- COMMERCE_PAYMENT_EXPIRY_POLL_MS defaults to 30000 (bounded 5s–5m).
- COMMERCE_PAYMENT_EXPIRY_BATCH_SIZE defaults to 50 (bounded 1–200).
- Worker is idempotent and uses tenant transactions plus row-level SKIP LOCKED.
- Schedule/deploy the worker separately; GitHub Actions are intentionally not enabled or triggered by this phase.

## Remaining
- Provider-side settlement/reconciliation remains callback- and provider-adapter-dependent.
- Automated refund execution for late captures is not included; late captures are explicitly flagged for refund review.
- Database migration, worker runtime, provider sandbox, concurrent session race and browser/iOS/Android E2E are not executed here.
- Failed payment requires a fresh order; retrying a failed order's same payment is intentionally blocked.
