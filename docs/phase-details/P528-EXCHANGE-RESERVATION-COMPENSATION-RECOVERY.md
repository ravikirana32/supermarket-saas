# P528 — Exchange replacement reservation compensation recovery

## Delivered
- Added a store-scoped, MFA-protected recovery action for batches explicitly marked `compensation_required`.
- Re-enumerates every active inventory reservation tied to the exchange quote, including reservations created before an exchange mapping row was committed.
- Retries idempotent inventory releases and updates exchange reservation links to released.
- The request remains `compensation_required` while any active reservation or release failure remains; it transitions to failed/compensated only when no active holds remain.

## Validation
- Focused source contract authored, not executed.
- PostgreSQL/RLS, inventory concurrency, interrupted compensation simulation, build and store acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
