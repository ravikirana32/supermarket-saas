# P552 — Exchange carrier tracking reconciliation worker

## Delivered
- Added durable tracking poll schedule and attempt/failure counters for carrier shipments linked to exchange replacement fulfilments.
- Added a dedicated worker that polls due exchange carrier shipments through the existing carrier tracking adapter and applies provider events through the immutable carrier webhook event path.
- Successful polls schedule the next check in five minutes and reset consecutive failures.
- Failed polls use capped exponential backoff (five-minute base, six-hour cap); after twelve consecutive failures polling is disabled for operator review.
- Poll interval and batch size are bounded; worker supports one-shot execution and graceful shutdown.
- Standard delivery carrier shipments are not selected by this worker.

## Validation
- Source contract authored, not executed.
- Migration/rollback, PostgreSQL/RLS, carrier sandbox/webhooks, TypeScript/build and production acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
