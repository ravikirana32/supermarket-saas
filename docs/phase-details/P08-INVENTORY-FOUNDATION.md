# P08 — Inventory Foundation

## Objective
Introduce tenant-isolated stock locations, balances, immutable movements, transfers and reservation foundations, using the P06 product/variant catalogue and P04 warehouses.

## Delivered
- Tenant-owned stock locations linked to existing warehouses.
- Stock balances per tenant, warehouse, location and product variant.
- Physical on-hand, reserved, damaged and quarantined quantity buckets.
- Immutable stock movement ledger with idempotency keys.
- Receipts, issues, positive/negative adjustments, damage classification and quarantine classification.
- Atomic two-sided location transfers with paired `transfer_out` / `transfer_in` ledger records.
- Stock reservation and release APIs.
- Balance and movement history read APIs.
- Row-level locking (`FOR UPDATE`) for concurrent balance mutations.
- Database constraints for non-negative quantities and bucket totals.
- Tenant RLS and composite tenant foreign keys.
- Tenant permission codes for stock reads, location management, receipts, issues, adjustments, transfers and reservations.

## API
- `POST /api/inventory/locations` — `inventory.location.manage`
- `POST /api/inventory/receipts` — `inventory.stock.receive`
- `POST /api/inventory/issues` — `inventory.stock.issue`
- `POST /api/inventory/adjustments` — `inventory.stock.adjust`
- `POST /api/inventory/damage` — `inventory.stock.adjust`
- `POST /api/inventory/quarantine` — `inventory.stock.adjust`
- `POST /api/inventory/transfers` — `inventory.stock.transfer`
- `POST /api/inventory/reservations` — `inventory.stock.reserve`
- `POST /api/inventory/reservations/:reservationId/release` — `inventory.stock.reserve`
- `GET /api/inventory/stock` — `inventory.stock.read`
- `GET /api/inventory/movements` — `inventory.stock.read`

## Quantity semantics
- Quantities use up to three decimal places, stored as `NUMERIC(18,3)`.
- `on_hand` is physical stock present in the location.
- `reserved`, `damaged` and `quarantined` are non-available buckets within physical on-hand.
- `available = on_hand - reserved - damaged - quarantined`.
- Issue and transfer operations can consume only available stock.
- Damage and quarantine change availability classification but do not reduce physical on-hand.
- Adjustment accepts `adjustmentDirection: increase|decrease`; decrease cannot consume reserved/damaged/quarantined stock.
- Receipt increases physical on-hand.
- Transfer executes both location updates and both ledger rows in one database transaction.

## Idempotency and concurrency
- Each mutation requires a caller-supplied idempotency key.
- Repeated keys in a tenant replay the original movement result instead of applying stock twice.
- Transaction-scoped PostgreSQL advisory locks serialize concurrent requests using the same tenant idempotency key.
- Balance rows are created as needed and locked before mutation.
- Transfers lock locations in stable ID order and update source and destination in one transaction.
- The stock movement table rejects UPDATE and DELETE operations.

## Migration
`202611240007-inventory-foundation.sql`

## Acceptance checklist
- [ ] Apply migrations P01-P08 on a clean PostgreSQL database.
- [ ] Verify duplicate receipt/issue/transfer requests do not double-apply.
- [ ] Verify concurrent issues cannot oversell available stock.
- [ ] Verify transfer creates paired ledger rows or rolls back both sides.
- [ ] Verify reserved/damaged/quarantined quantities are excluded from available stock.
- [ ] Verify cross-tenant warehouse/location/variant references are rejected.
- [ ] Verify RLS with distinct tenant contexts and a non-owner application role.
- [ ] Verify stock movement UPDATE/DELETE are rejected.
- [ ] Run TypeScript build and database-backed API integration tests.

## Known limitations
- Reservation release is implemented; reservation fulfillment/expiry worker and order cancellation integration remain open.
- No supplier purchase order, goods-received note approval, stocktake workflow, batch/serial/expiry tracking or valuation ledger yet.
- Inventory valuation methods and cost-layer accounting are deferred.
- The adjustment API currently records a generic adjustment without a mandatory reason code or approval threshold.
- Idempotency keys are tenant-unique, but request-body fingerprint mismatch detection is not yet implemented.
- The simple contract test is not a database integration test.
- Runtime verification, PostgreSQL migration execution and TypeScript build have not been run.
