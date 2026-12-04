# P517 — Return POD order and identity integrity

## Delivered
- Added composite foreign keys ensuring the return request, linked delivery and order are the same tenant-owned order.
- Bound the immutable POD link to the exact proof tuple: proof ID, delivery ID, tenant, driver and proof-created timestamp.
- Return inspection completion now revalidates exact order/delivery/driver/timestamp correlation as well as delivered state.
- Store Admin exposes linked delivery, driver identity and proof timestamp alongside the proof ID.

## Validation
- Focused source contract authored, not executed.
- Migration/rollback, PostgreSQL constraint/RLS, API, TypeScript/build and browser acceptance remain owner-deferred.
- GAP-211 remains PARTIAL; this phase strengthens POD integrity but does not complete all return/exchange lifecycle scope.
