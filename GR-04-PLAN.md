# GR-04 — Inventory and Warehouse Operations

## Objective
Close functional inventory and warehouse gaps while preserving the existing P08/P09 stock ledger and warehouse services. GR-04 remains separate from the original P01-P30 feature numbering.

## Scope and exit criteria
1. Stock authority, immutable movement ledger and inventory adjustment governance.
2. Stocktake, cycle count and reconciliation.
3. Reservation fulfillment, expiry and cancellation/release integration.
4. Receiving, put-away, picking, dispatch and transfer lifecycle correctness.
5. Partial transfer receipt and in-transit damage/loss handling.
6. Idempotency fingerprint enforcement and durable failure recovery.
7. Tenant RLS, concurrency and API/UI integration evidence.

## Delivery increments
- GR4-01 — Stocktake and cycle-count foundation: DELIVERED (source). Adds tenant-scoped stocktake snapshots, count entry, retrieval and transactional variance posting. GAP-049 resolved at source level.\n- GR4-02 — Reservation fulfillment and expiry: DELIVERED (source). Adds atomic fulfillment and a bounded tenant-aware expiry worker. GAP-043/GAP-052 remain PARTIAL pending order lifecycle integration and runtime verification.\n- GR4-03 — Adjustment governance and idempotency: DELIVERED (source). Adds reason codes, approval policy, separation of duties, immutable decision audit and fingerprint-bound idempotency. GAP-044/GAP-047 resolved at source level.
- GR4-02 onward — adjustment governance, reservation lifecycle and warehouse workflow hardening.

## Current status
IN PROGRESS. No runtime or database-backed verification is claimed. The current environment lacks installed project dependencies and PostgreSQL/Docker services. Keep verification gaps open until executed in the user's local environment or CI.

## Current register snapshot after GR4-02
- 235 unique gap IDs: 107 OPEN, 107 PARTIAL, 21 RESOLVED (214 outstanding).

## Current register snapshot after GR4-03
- 235 unique gap IDs: 107 OPEN, 105 PARTIAL, 23 RESOLVED (212 outstanding).\n

## GR4-04 — Warehouse transfer and receiving reliability
- DELIVERED (source): partial transfer reconciliation; separate good/damaged/lost quantity accounting; append-only tenant-scoped transfer events; fingerprint-bound idempotency; outstanding quantity validation; transfer audit/list APIs; dedicated permissions.
- Migration: `202611250044-gr04-transfer-receiving-reliability.sql`.
- GAP-043, GAP-052 and GAP-055 moved to RESOLVED at source level.
- GR-04 remains IN PROGRESS: batch balance propagation, receipt quality inspection, durable multi-step recovery/outbox, operational UI, and runtime/concurrency verification remain.

## Current register snapshot after GR4-04
- 235 unique gap IDs: 106 OPEN, 103 PARTIAL, 26 RESOLVED (209 outstanding).

## GR4-05 — Batch traceability and receipt quality inspection
- DELIVERED (source): batch-aware put-away and inter-warehouse transfer balances/ledger movements; damaged/quarantined batch balance components; FEFO availability excludes blocked quantities; quality-required receipt lines defer stock posting until inspection; accepted quantities post to inventory; rejected quantities are retained in append-only inspection records; receipt completion waits for full inspection.
- Migration: `202611250045-gr04-batch-quality-traceability.sql`.
- GAP-053 and GAP-060 moved to RESOLVED at source level.
- GR-04 remains IN PROGRESS: durable outbox/recovery for multi-step warehouse operations, operational UI/reconciliation views and runtime verification remain.

## Current register snapshot after GR4-05
- 235 unique gap IDs: 105 OPEN, 102 PARTIAL, 28 RESOLVED (207 outstanding).

## GR4-06 — Durable warehouse operation recovery and operational control tower
- DELIVERED (source): tenant-scoped outbox, immutable attempt history, idempotent stock issue/receive/transfer replay, bounded exponential retry, stale lease recovery, dead-letter queue and manual requeue.
- All multi-transaction warehouse stock workflows now enqueue durable operations: receipt stock posting, quality-inspection acceptance, put-away, picking, transfer dispatch, transfer receipt and partial transfer reconciliation.
- Warehouse state finalization and outbox completion are committed in the same database transaction after the idempotent stock-ledger operation.
- Added worker command `pnpm --filter @supermarket/api warehouse:outbox-worker`.
- Added `/api/warehouse/operations/dashboard`, `/api/warehouse/operations/outbox`, dead-letter retry endpoint and warehouse control-tower UI.
- GAP-048 and GAP-069 resolved at source level. GAP-046 and GAP-057 moved to PARTIAL pending live PostgreSQL RLS/concurrency tests.

## Current register snapshot after GR4-06
- 235 unique gap IDs: 102 OPEN, 103 PARTIAL, 30 RESOLVED (205 outstanding).

### GR4-06 concurrency reservations
- Transfer receipt and partial discrepancy quantities are reserved under the transfer row lock before the outbox event is committed; pending quantities are converted into received/damaged/lost totals in the outbox finalization transaction.
- Put-away task creation reserves eligible received/accepted quantity; completion transitions tasks through `processing` and atomically converts pending put-away quantity to completed quantity.
- Pick confirmation transitions tasks through `processing` and commits the pick result with outbox completion. Duplicate requests must match the original aggregate and idempotency key.
- Outbox payload identity is immutable at the database layer; attempt history remains append-only.
