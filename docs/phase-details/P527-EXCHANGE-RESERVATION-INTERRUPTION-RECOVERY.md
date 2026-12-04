# P527 — Interrupted exchange reservation batch recovery

## Delivered
- Added a store-scoped, MFA-protected recovery endpoint for exchange replacement reservation batches left in `processing`.
- Recovery is blocked until the batch is at least five minutes old and rechecks that the quote remains inspection-complete and its settlement remains settled.
- Reuses stable per-replacement inventory idempotency identities and discovers already-created active stock reservations before creating durable exchange links.
- If recovery cannot complete safely, active reservations for that exchange are compensated; failures are retained as `compensation_required` for manual intervention.
- Completed batches replay safely; non-processing/failed batches are not silently restarted.

## Validation
- Focused source contract authored, not executed.
- PostgreSQL/RLS, worker interruption simulation, inventory concurrency, build and store acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
