# P404 — Moving-average valuation refresh for cost-layer changes

## Delivered
- Added a serialized moving-average position refresh function keyed by tenant, warehouse, location and variant.
- The read model now refreshes after stock and batch cost-layer inserts, updates and deletes, and after landed-cost or supplier-invoice variance adjustments are inserted, updated or deleted.
- Recalculation preserves per-currency separation and complete, partial, overallocated, mixed_currency and unavailable coverage states. It includes remaining landed-cost/supplier-variance adjustment value and never changes FIFO consumption or posted COGS journals.
- Added an advisory transaction lock per stock position to prevent concurrent refresh races and a rollback migration.

## Boundaries
- Historical movements that never received a cost layer still require an explicit cost remediation decision; this phase does not invent unit costs or rewrite historical COGS.
- Local PostgreSQL trigger-order/RLS/concurrency tests, migrations, build/typecheck and finance acceptance remain owner-deferred.

## Acceptance
- Added scripts/p404-moving-average-cost-layer-refresh-contract.test.mjs and a root test command. The contract is authored but not executed in this environment.
