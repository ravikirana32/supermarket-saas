# P10 — Batch and Expiry Management

## Delivered source
- Tenant-scoped batch master with batch code, supplier reference, manufacture/received/expiry/best-before dates and lifecycle status.
- Per-variant batch-tracking policy, mandatory expiry option and configurable expiry alert horizon.
- Batch-aware GRN receipt posting: tracked variants require a batch; receipt movements carry the batch ID and update the batch/location balance in the same inventory transaction.
- FEFO allocation recommendation endpoint ordered by earliest expiry, then received date and batch code. Expired and non-active batches are excluded.
- Near-expiry/expired stock report, batch trace view and quarantine/block/recall/close status transitions.
- Tenant RLS policies and composite tenant foreign keys for batch master and balances.

## API surface
- `PUT /api/inventory/variants/:variantId/batch-policy`
- `POST /api/inventory/batches`
- `POST /api/inventory/batches/:batchId/status`
- `POST /api/inventory/fefo-allocation`
- `GET /api/inventory/expiry-report?days=30`
- `GET /api/inventory/batches/:batchId/trace`
- GRN receive accepts optional `batchId`; batch-tracked variants require it.

## Important boundaries
- FEFO currently returns a locked allocation recommendation; it does not reserve quantities or automatically rewrite existing warehouse pick tasks.
- P09 put-away and inter-warehouse transfer workflows still move aggregate stock without batch-level balance movement. Do not use those workflows for batch-tracked stock until P10.1 closes the transfer propagation gap.
- Supplier reference is a traceability field, not a foreign key to a supplier master; supplier management is P11.
- Expiry report is request-driven. No scheduled alert worker or notification delivery is included.
- Batch status changes block new batch-specific issues, but do not automatically relocate existing stock into quarantine locations or reverse prior sales.
- Full sales/returns traceability, recall impact workflow, write-off posting and batch-aware reservation lifecycle remain follow-up work.

## Migration
`database/migrations/202611240009-batch-expiry.sql`

Apply after migrations P01–P09. Migration execution was not performed as part of this source package.
