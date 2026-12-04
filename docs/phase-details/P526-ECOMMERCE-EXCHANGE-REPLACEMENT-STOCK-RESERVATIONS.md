# P526 — Ecommerce exchange replacement inventory reservation

## Delivered
- Added a store-scoped replacement reservation endpoint for accepted ecommerce exchanges.
- Reservation is gated on completed return inspection and a settled exchange price difference.
- Requires an exact match to all immutable replacement quote lines and explicit warehouse/location selection per line.
- Uses the inventory reservation service with stable per-line idempotency keys and durable tenant-scoped exchange-to-inventory reservation links.
- Multi-line partial failure triggers compensating reservation releases. Failed compensation is explicitly recorded as `compensation_required`; no silent success is returned.
- Store API requires `commerce.order.manage` and recent MFA.

## Validation
- Focused source contract authored, not executed.
- Migration/rollback, PostgreSQL/RLS, inventory concurrency, TypeScript/build, browser and store acceptance remain owner-deferred.
- Batch-tracked variants are subject to the inventory service's existing FEFO reservation restriction.
- GAP-211 remains PARTIAL; payment/refund collection, replacement order fulfilment and COGS/ledger convergence remain open.
