# P553 — Exchange carrier booking recovery worker

## Delivered
- Added durable next-attempt scheduling and last-reconciliation/dead-letter timestamps for carrier shipments linked to exchange replacement fulfilments.
- Added a tenant-scoped worker for exchange carrier shipments in creating/outcome_unknown states.
- Worker reuses the P551 carrier adapter's provider lookup-before-retry and stable idempotency key; it never blindly creates a new carrier shipment identity.
- Retry backoff is capped (30-second base, one-hour maximum). After eight attempts, or a definitive provider rejection, the shipment moves to manual_review and automatic recovery stops.
- Requires a dedicated service-user UUID with active membership in target tenants; poll interval and batch size are bounded.
- Supports one-shot execution, graceful shutdown and structured per-quote outcome logs.

## Operations
- Configure `EXCHANGE_CARRIER_BOOKING_WORKER_USER_ID`, `EXCHANGE_CARRIER_BOOKING_POLL_MS` and `EXCHANGE_CARRIER_BOOKING_BATCH_SIZE`.
- Start with `npm run commerce:exchange-carrier-booking-worker`; use `-- --once` for a single pass.
- Manual-review shipments can be re-evaluated through the existing store/MFA carrier-booking endpoint after operator review.

## Validation
- Source contract authored, not executed.
- Migration/rollback, PostgreSQL/RLS, carrier sandbox/webhook, TypeScript/build and production acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
