# P536 — Exchange replacement fulfilment and inventory issue

## Delivered
- Added a durable replacement fulfilment record for settled, inspected exchanges with a complete replacement stock reservation.
- Captures the original order shipping-address snapshot and exact replacement-line, variant, warehouse, location, quantity and stock-reservation identity.
- Store operators can create the fulfilment with an idempotency key and dispatch it through the inventory reservation fulfilment service.
- Inventory issue uses stable per-fulfilment/per-line idempotency keys; partial failures remain visible and can be retried.
- Interrupted `dispatching` batches are recoverable because completed inventory movements replay by idempotency identity.
- Store writes require order-management permission and recent MFA.

## Validation
- Focused source contract authored, not executed.
- Migration/rollback, PostgreSQL/RLS, inventory concurrency, TypeScript/build and store acceptance remain owner-deferred.
- This records inventory issue and fulfilment preparation, not carrier booking or proof of delivery. GAP-211 remains PARTIAL.
