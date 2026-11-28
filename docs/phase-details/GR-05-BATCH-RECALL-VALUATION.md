# GR-05 — Batch, recall, expiry and valuation

GR5-01 extends P10 batch/expiry and GR-04 warehouse propagation. It introduces tenant-scoped FEFO reservations, serial unit lifecycle, recall impact records, scheduled expiry alerts, FIFO cost layers and finance valuation integration.

## Main APIs

- `PUT /api/inventory/variants/:variantId/batch-policy` — includes optional serial tracking.
- `GET /api/inventory/batches` and `GET /api/inventory/batches/:batchId/trace`.
- `POST /api/inventory/fefo-reservations`, `/release`, `/fulfill`.
- `POST /api/inventory/batches/:batchId/cost-layers` and `GET /api/inventory/reports/batch-cost-valuation`.
- `POST /api/inventory/batches/:batchId/recalls`, `GET /api/inventory/batch-recalls`, `GET /api/inventory/batch-recalls/:recallId`, and `POST /api/inventory/batch-recalls/:recallId/close`.
- `PUT /api/inventory/warehouses/:warehouseId/batch-expiry-alert-policy` and `GET /api/inventory/batch-expiry-alerts`.
- `POST /api/inventory/serial-units` and `POST /api/inventory/serial-units/:serialUnitId/status`.
- `POST /api/finance/inventory-valuations/from-batch-cost-layers`.

POS and ecommerce checkout use FEFO batch reservations when batch tracking is enabled. Warehouse pick tasks are split across batches by expiry date, are idempotent, reserve the allocated quantities and serials, fulfil against the assigned batch, release short-pick quantities, and support cancellation before picking starts. Sale issues and POS returns preserve batch identity. Serial-tracked variants require whole-unit quantities and serial inventory at the selected warehouse/location.

## Costing

A cost layer is recorded after receipt when supplier invoice or landed cost is available. Issue/write-off consumes FIFO layers. Transfer-out consumes source layers and transfer-in creates destination cost layers. POS customer return receipts restore cost to the originating batch. The valuation posting API fails closed if positive stock is not fully covered by cost layers or currency does not match the store/finance functional currency.

## Recall and expiry

A recall marks the batch recalled, releases active batch reservations, marks serial units recalled, records affected issue movements and linked ecommerce orders/POS bills, and queues customer messages where an ecommerce customer contact is available. Expiry alerts use warehouse overrides or variant policy defaults and queue messages through the existing notification outbox.

## Runtime gate

All implementation is source-level until migration 047, PostgreSQL RLS, concurrency, API and E2E suites are run in the project runtime. See `GR-05-VERIFICATION-REPORT.md` and GAP-066. GAP-046 and GAP-057 remain deferred for later PostgreSQL validation.
