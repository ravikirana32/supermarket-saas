# P09 — Warehouse Operations

## Objective
Add operational warehouse workflows over P08 inventory: zones/bins, goods receiving, put-away, pick waves, dispatch and controlled inter-warehouse transfer states.

## Delivered
- Warehouse zones with receiving/storage/picking/dispatch/returns/quarantine types.
- Warehouse bins linked to zones and existing stock locations.
- Inbound receipt header and line records, supplier reference, expected and received quantities.
- Receipt posting idempotency records.
- GRN receiving posts stock through the P08 receipt movement service.
- Receipt completion requires expected quantities to be received.
- Put-away tasks move stock from receiving location to destination using the P08 transfer ledger operation.
- Pick waves and pick tasks with release and pick confirmation.
- Confirmed picks issue stock through P08 inventory service.
- Dispatch record and wave dispatch transition after all tasks reach picked/short/cancelled.
- Inter-warehouse transfer order states: draft, approved, in_transit, received, cancelled.
- Transfer dispatch issues from source; transfer receipt posts into destination. This avoids crediting destination stock while goods are still in transit.
- Tenant RLS policies and tenant-composite foreign keys on all warehouse operation tables.
- Permission codes and authenticated tenant-scoped API routes.

## API
- `POST /api/warehouse/zones`
- `POST /api/warehouse/bins`
- `POST /api/warehouse/receipts`
- `POST /api/warehouse/receipts/:receiptId/lines`
- `POST /api/warehouse/receipts/:receiptId/lines/:lineId/receive`
- `POST /api/warehouse/receipts/:receiptId/complete`
- `POST /api/warehouse/putaway/tasks`
- `POST /api/warehouse/putaway/tasks/:taskId/complete`
- `POST /api/warehouse/pick-waves`
- `POST /api/warehouse/pick-waves/:waveId/tasks`
- `POST /api/warehouse/pick-waves/:waveId/release`
- `POST /api/warehouse/pick-tasks/:taskId/confirm`
- `POST /api/warehouse/dispatches`
- `POST /api/warehouse/transfers`
- `POST /api/warehouse/transfers/:transferId/:action` where action is `approve`, `dispatch`, `receive` or `cancel`.

Permissions are `warehouse.zone.manage`, `warehouse.receipt.manage`, `warehouse.putaway.manage`, `warehouse.picking.manage`, `warehouse.dispatch.manage` and `warehouse.transfer.manage`.

## Posting semantics
- Draft receipts and draft pick waves do not change stock.
- Receiving posts stock to the designated receiving location.
- Put-away transfers stock to a destination stock location.
- Pick confirmation issues stock from its selected location.
- Dispatch is allowed only when all pick tasks are in a terminal picked/short/cancelled state.
- Transfer approval does not move stock.
- Transfer dispatch issues stock from source and marks the transfer in transit.
- Transfer receipt credits destination and marks transfer received.
- All stock posting delegates to the P08 inventory movement service.

## Migration
`202611240008-warehouse-operations.sql`

## Acceptance checklist
- [ ] Apply P01-P09 migrations on a clean PostgreSQL database.
- [ ] Verify receipt line cannot receive beyond expected quantity.
- [ ] Verify duplicate receipt idempotency key does not double-post.
- [ ] Verify put-away moves quantity from receiving to storage location.
- [ ] Verify picking cannot exceed available stock.
- [ ] Verify dispatch is blocked while open pick tasks remain.
- [ ] Verify transfer approval does not post stock.
- [ ] Verify transfer dispatch reduces source available stock and does not credit destination until receipt.
- [ ] Verify transfer receipt credits destination exactly once.
- [ ] Verify tenant RLS and cross-tenant FK isolation for every warehouse operation table.
- [ ] Run TypeScript build and database-backed integration tests.

## Known limitations
- Supplier purchase order integration and supplier master linkage are not implemented.
- Receipt line partial acceptance/rejection, quality inspection and discrepancy approval are incomplete.
- Pick wave allocation is manual; no FEFO/zone-optimized allocation or order integration.
- Dispatch records are internal; courier/manifest/shipping provider integration is not implemented.
- Transfer receive is modeled as full receipt; partial transfer receipt and loss/damage-in-transit are deferred.
- Some workflow transitions and stock posting cross service transactions; failure recovery/outbox orchestration requires integration testing and hardening.
- A placeholder contract test is included; no PostgreSQL runtime, TypeScript build or live API tests have been run.
