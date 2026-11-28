# P13 — Inventory Reporting

## Objective
Provide tenant-scoped inventory visibility and controlled stocktake workflows on top of the immutable P08 stock movement ledger.

## Delivered source scope
- Stock position by warehouse, location and variant: on-hand, reserved, damaged, quarantined and calculated available quantity.
- Movement history filtered by warehouse/location/variant/date, including reference, actor and reason notes.
- Batch expiry exposure using batch balances, expiry date and remaining available quantity.
- Movement-age analysis with recent/slow/non-moving/dead classifications. This is a stock movement proxy, not sales-derived velocity.
- Estimated inventory value using the latest effective supplier price by variant. Every row is labeled as an estimate; it is not FIFO/weighted-average accounting valuation and does not include landed cost, tax, discounts or currency conversion.
- Replenishment run summary.
- Stocktake workflow: snapshot existing positive stock, record counts, submit only when all seeded lines are counted, and post signed variances through the existing P08 adjustment service with deterministic idempotency keys.
- CSV export via `?format=csv` for reporting endpoints.
- Tenant RLS and separate reporting/stocktake permissions.

## APIs
- `GET /api/reports/inventory/stock-position`
- `GET /api/reports/inventory/movements`
- `GET /api/reports/inventory/expiry?days=30`
- `GET /api/reports/inventory/aging?days=30`
- `GET /api/reports/inventory/valuation`
- `GET /api/reports/inventory/replenishment`
- Add `format=csv` to any report endpoint for CSV download.
- `POST /api/inventory/stocktakes`
- `GET /api/inventory/stocktakes/:id`
- `PUT /api/inventory/stocktakes/:id/lines/:lineId/count`
- `POST /api/inventory/stocktakes/:id/submit`
- `POST /api/inventory/stocktakes/:id/post`

Common report filters: `warehouseId`, `locationId`, `variantId`, `from`, `to`, `limit`; aging/expiry also accept `days`.

## Stocktake controls
- Count lines capture the system quantity at stocktake creation; subsequent changes do not rewrite the snapshot.
- Counted values cannot be negative.
- Submission is blocked until all generated lines have counts.
- Posting delegates every variance to `adjustStock`; no direct balance mutation is introduced.
- Each variance uses `stocktake:<stocktakeId>:<lineId>` as its idempotency key. A failed partial post can be retried safely against already-posted movement IDs.
- The current first iteration snapshots only positive existing stock rows. It does not generate blind-count lines for expected-zero/newly discovered items or freeze movement during count.

## Explicit limitations / not included
- No POS/ecommerce sales history exists yet, so slow/dead classification is based on last stock movement and must not be interpreted as sales velocity.
- Supplier price is only an estimated cost proxy; no perpetual cost layers, weighted average/FIFO, landed cost allocation, realized margin or GL posting.
- Supplier performance report remains the P11 fill-rate report; on-time, quality and price variance are not yet available.
- Scheduled report snapshots, scheduled alerts, threshold notifications and delivery channels are not implemented.
- CSV responses are in-memory and bounded by report query limits; large-scale asynchronous export jobs are deferred.
- Stocktake does not freeze stock movements or reconcile batch-level quantities independently.
- No migration, TypeScript build, PostgreSQL, RLS or API runtime test has been executed in this environment.

## Verification checklist
1. Apply migrations P01 through P13 to a clean PostgreSQL database.
2. Confirm each reporting query returns only the authenticated tenant's rows under forced RLS.
3. Validate available quantity and batch expiry exposure against known balances.
4. Validate date filters and CSV quoting with commas, quotes and Unicode.
5. Verify estimated valuation is null when no effective supplier price exists.
6. Create a stocktake, count all lines, submit, post and verify adjustment ledger entries.
7. Simulate a failure after one variance and retry; confirm no duplicate stock movement.
8. Verify permission-denied behavior for reporting and posting roles.

## Exit status
Source implementation delivered; runtime verification pending. P14 is POS foundation.
