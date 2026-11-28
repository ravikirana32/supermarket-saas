# GR-04 — Inventory and Warehouse Operations

## Increment GR4-01 — Stocktake and cycle-count foundation

### Delivered in source
- Added tenant-scoped stocktake headers and count lines with composite tenant foreign keys and forced row-level security.
- Creating a stocktake snapshots the current on-hand balances for active locations in the selected warehouse.
- Added count entry with non-negative three-decimal quantities and actor/time attribution.
- Added stocktake retrieval with line-level expected, counted and variance quantities.
- Finalization is transactional: all lines must be counted; stocktake header is locked; balance rows are locked; all variance adjustments and the completed status commit together or roll back together.
- Finalization rejects a stock balance changed since the count snapshot, preventing a stale count from overwriting intervening stock movements.
- Negative variances cannot reduce on-hand below reserved, damaged and quarantined protected quantities.
- Every variance posts an append-only `adjustment` movement with a deterministic stocktake/line idempotency key.
- Added `inventory.stocktake.manage` permission and authenticated tenant-scoped routes.

### API
- `POST /api/inventory/stocktakes`
- `GET /api/inventory/stocktakes/:stocktakeId`
- `POST /api/inventory/stocktakes/:stocktakeId/lines/:lineId/count`
- `POST /api/inventory/stocktakes/:stocktakeId/finalize`

### Migration
- `202611250042-gr04-stocktake-cycle-count.sql`

### Verification
- Added stocktake lifecycle, signed variance and protected-stock contract tests.
- Source-level review performed.
- PostgreSQL migration execution, RLS integration, concurrent stock movement tests, TypeScript build and API integration tests have not been executed in this environment. They remain release gates.

### Remaining GR-04 scope
- Mandatory adjustment reason codes and approval thresholds.
- Reservation fulfillment, expiry worker and order-cancellation integration.
- Strong request fingerprint enforcement for idempotency-key reuse.
- Full warehouse transfer partial receipt and damage/loss handling.
- Receipt/pick/transfer durable recovery and failure compensation.
- Runtime concurrency, RLS, migration and end-to-end verification.


## Increment GR4-02 — Reservation fulfillment and expiry

### Delivered in source
- Added explicit reservation fulfillment API. Fulfillment atomically reduces both physical on-hand and reserved quantities, marks the reservation fulfilled and writes an immutable issue movement.
- Fulfillment is idempotent by tenant-scoped movement key and locks the reservation and balance rows.
- Added bounded expiry processing with `FOR UPDATE SKIP LOCKED`; expired reservations release reserved quantity and write immutable release movements in the same transaction.
- Added a tenant-aware worker that iterates active tenants and processes bounded batches.
- Added configurable poll interval and batch size, with safe bounds.
- Added package scripts to run the worker.

### API and worker
- `POST /api/inventory/reservations/:reservationId/fulfill`
- `pnpm inventory:reservation-expiry-worker`

### Remaining
- Automatic release when a commerce order is cancelled/expired remains to be integrated with the commerce lifecycle.
- Worker operational supervision, runtime tests and concurrency validation remain release gates.


## Increment GR4-03 — Adjustment governance and idempotency hardening

### Delivered in source
- Added a tenant-level adjustment policy with a quantity threshold and an option requiring approval for every decrease.
- Added mandatory adjustment reason codes: cycle count, damage correction, receiving discrepancy, shrinkage, found stock, write-off and other.
- Replaced the direct adjustment route with a governed request flow. Requests below policy thresholds are automatically approved and applied; requests above threshold or covered by the decrease policy remain pending.
- Added approve/reject workflow with separation of duties: the requester cannot approve their own request.
- Added immutable append-only adjustment decision history, including automatic policy approvals and manual decisions.
- Added a pending/approved/rejected/applied request lifecycle and request listing with decision history.
- Added SHA-256 request fingerprints to stock movements. Reusing an idempotency key with a different payload now fails with HTTP 409.
- Applied fingerprint checks to receipts, issues, damage, quarantine, adjustment, transfers, reservation, release and fulfilment paths. Expiry movements use deterministic reservation-derived fingerprints. POS bill holds/issues/cancellation releases, e-commerce order holds/issues/cancellation releases and POS return-to-stock ledger movements also persist deterministic request fingerprints.
- Adjustment request creation is independently fingerprinted and idempotent; approved-but-not-yet-applied requests can resume application on retry.

### APIs
- `POST /api/inventory/adjustments`
- `GET /api/inventory/adjustment-policy`
- `PUT /api/inventory/adjustment-policy`
- `GET /api/inventory/adjustment-requests?status=pending`
- `POST /api/inventory/adjustment-requests/:requestId/decision`

### Permissions
- `inventory.adjustment.policy.manage`
- `inventory.adjustment.approve`
- Tenant-owner role receives both permissions by migration.

### Migration
- `202611250043-gr04-adjustment-governance-idempotency.sql`

### Gap impact
- GAP-044 moved to RESOLVED at source level.
- GAP-047 moved to RESOLVED at source level.
- Runtime, migration, RLS and concurrency verification remain separate release gates.

## GR4-04 — Transfer and receiving reliability

Migration `202611250044-gr04-transfer-receiving-reliability.sql` extends transfer orders with received, damaged and lost quantities, adds partial-receipt and exception states, and creates the forced-RLS `warehouse_ops.transfer_events` ledger.

### APIs
- `POST /api/warehouse/transfers/:transferId/reconcile`
- `GET /api/warehouse/transfers`
- `GET /api/warehouse/transfers/:transferId`

The reconciliation endpoint accepts `receivedQuantity`, `damagedQuantity`, `lostQuantity`, `idempotencyKey`, `reasonCode` (required when damaged/lost quantities are reported), and notes. Good units post to destination inventory; damaged/lost units are recorded as explicit transit discrepancies rather than saleable stock. Quantity over-receipt and idempotency-key payload mismatch fail closed.

### Gap impact
- GAP-043 and GAP-052 resolved at source level after order reservation release integration source review.
- GAP-055 resolved at source level.
- Crash-window recovery across stock posting and transfer state remains open; no atomicity claim is made.

## GR4-05 — Batch traceability and receiving quality

Migration `202611250045-gr04-batch-quality-traceability.sql` adds damaged/quarantined components to batch balances, batch references to warehouse transfer orders, and quality-required inspection fields plus a forced-RLS append-only receipt inspection ledger.

### Batch propagation
- Put-away transfers the receipt line's batch ID.
- Inter-warehouse transfer dispatch and receipt retain the transfer batch ID.
- Partial transfer reconciliation posts accepted quantities to the same batch.
- Stock movement records preserve batch IDs; FEFO available quantity excludes reserved, damaged and quarantined amounts.

### Quality-required receiving
- Configure `qualityRequired: true` when adding a receipt line.
- Receiving records the physical quantity but defers inventory posting.
- `POST /api/warehouse/receipts/:receiptId/lines/:lineId/inspect` accepts accepted/rejected quantities, requires a reason for rejected units, and binds idempotency keys to request fingerprints.
- Accepted units post to inventory only after inspection; rejected units remain recorded in the inspection ledger and are not added to saleable stock.
- Receipt completion and put-away quantities are gated by inspection completion/accepted quantity.

GAP-053 and GAP-060 are RESOLVED at source level. Runtime verification remains pending.

## GR4-06 — Durable warehouse operation recovery and control tower

Migration `202611250046-gr04-warehouse-outbox-recovery.sql` adds a tenant-isolated operation outbox and append-only attempt history. Events bind idempotency keys to request fingerprints, persist operation payloads and finalization actions, track worker leases, retry with bounded exponential backoff and move exhausted events to dead letter. Operators can requeue dead-letter operations without resetting the immutable attempt sequence.

### Durable operations
The following workflows now enqueue stock-ledger operations before processing:
- GRN stock posting (the receipt posting record and outbox event are created in the same transaction)
- Accepted stock from quality inspection (inspection history and outbox event are created in the same transaction)
- Put-away stock transfer and task completion
- Pick confirmation stock issue and pick-task completion
- Transfer dispatch and full receipt
- Partial transfer receipt, damaged/lost reconciliation and transfer event history

The inventory service operations are idempotent. If a worker fails after a stock movement commits but before warehouse state finalization, the retry safely replays the same stock idempotency key, then commits domain state finalization and outbox completion together.

### Worker and operational APIs
- Worker: `pnpm --filter @supermarket/api warehouse:outbox-worker`
- `GET /api/warehouse/operations/dashboard`
- `GET /api/warehouse/operations/outbox`
- `POST /api/warehouse/operations/outbox/:outboxId/retry`
- Added tenant-admin warehouse control-tower tab for receiving, put-away, transfer exceptions, pick waves, outbox state and dead-letter retries.

GAP-048 and GAP-069 are RESOLVED at source level. GAP-046 and GAP-057 are PARTIAL because RLS and concurrency protections are implemented but live PostgreSQL integration tests have not been executed.

### GR4-06 concurrency reservations
- Transfer receipt and partial discrepancy quantities are reserved under the transfer row lock before the outbox event is committed; pending quantities are converted into received/damaged/lost totals in the outbox finalization transaction.
- Put-away task creation reserves eligible received/accepted quantity; completion transitions tasks through `processing` and atomically converts pending put-away quantity to completed quantity.
- Pick confirmation transitions tasks through `processing` and commits the pick result with outbox completion. Duplicate requests must match the original aggregate and idempotency key.
- Outbox payload identity is immutable at the database layer; attempt history remains append-only.

### PostgreSQL integration harness

`backend/api/src/warehouse-ops/warehouse-ops-postgres.integration.test.ts` is an opt-in integration suite. Configure `DATABASE_URL`, valid `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`, `WAREHOUSE_TEST_TENANT_A` and `WAREHOUSE_TEST_TENANT_B` against a dedicated migrated test database, using a non-superuser application role. Then run:

```bash
pnpm --filter @supermarket/api test -- warehouse-ops-postgres.integration.test.ts
```

It verifies concurrent same-key outbox enqueue, request fingerprint mismatch rejection, stale worker lease recovery and tenant isolation. No execution is claimed until the suite is run against PostgreSQL.
