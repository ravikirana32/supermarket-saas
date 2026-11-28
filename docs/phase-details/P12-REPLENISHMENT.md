# P12 — Replenishment Management

## Delivered source
- Per-warehouse/per-variant replenishment policies: minimum, maximum, reorder point, safety stock, average daily demand, review period, preferred supplier mapping and enabled flag.
- Replenishment run snapshots available stock from P08 inventory balances and outstanding quantity from approved/submitted/partially received P11 purchase orders.
- Reorder trigger is `max(reorder point, safety stock + average daily demand × supplier lead time)`.
- Target stock is the greater of configured maximum stock and reorder trigger plus review-period demand.
- Suggested order quantity is target stock minus available stock and open PO quantity, floored at zero.
- Supplier selection uses preferred supplier mapping when configured, then preferred flag and shortest lead time; current effective supplier price is snapshotted.
- MOQ and pack size round suggestions upward to orderable quantities.
- Proposal lines retain calculation inputs and skipped reasons when no active supplier or current supplier price exists.
- Run review/approval and conversion into one or more draft P11 purchase orders, grouped by supplier.
- Conversion records run-line to PO-line linkage and is transaction-scoped/idempotent through unique conversion per run line.
- Tenant RLS, composite tenant references, permissions and APIs.

## API surface
- `PUT /api/replenishment/policies`
- `GET /api/replenishment/policies?warehouseId=...`
- `POST /api/replenishment/runs`
- `GET /api/replenishment/runs/:runId`
- `POST /api/replenishment/runs/:runId/approve`
- `POST /api/replenishment/runs/:runId/convert`

## Calculation model
The current proposal engine uses operator-maintained average daily demand. It does not yet derive demand from POS/ecommerce sales history. Available stock excludes reserved, damaged and quarantined units. Outstanding purchase-order quantities are deducted to avoid duplicate ordering. Suggestions are rounded up to supplier MOQ and pack size.

## Boundaries and limitations
- No scheduled BullMQ/cron worker is installed; a run can be labelled `scheduled` but must be invoked by an external scheduler/manual API call.
- Demand is manually configured; sales history, seasonality, promotions, forecast confidence and reservations by expected fulfillment date are not modeled.
- Outstanding transfer-in quantities are not included.
- Supplier selection currently uses one eligible supplier per variant and does not compare total landed cost, supplier price minimum quantities, contract tiers or delivery calendars.
- Generated purchase orders remain in `draft` status and require the P11 approval/submission workflow.
- Conversion currently uses a zero tax rate; finance/tax engine integration and approval of tax treatment remain outstanding.
- No replenishment-to-inter-warehouse-transfer proposal is included in this phase.
- Runtime migrations, TypeScript compilation, integration tests and scheduler verification were not executed.

## Migration
`database/migrations/202611240011-replenishment.sql`
