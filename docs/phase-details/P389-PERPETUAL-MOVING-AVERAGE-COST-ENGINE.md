# P389 — Perpetual moving-average inventory cost engine

## Delivered
- Added tenant-scoped moving-average balances keyed by warehouse, location, variant and currency.
- A late-order AFTER INSERT trigger refreshes the moving-average read model after existing FIFO/batch cost capture, consumption, transfer and return-cost triggers have updated their source layers.
- Recomputes remaining quantity, inventory value including unconsumed landed-cost/supplier-variance adjustments, and rounded average unit cost.
- Keeps currencies separate. `complete`, `partial`, `overallocated`, `mixed_currency` and `unavailable` coverage states make missing or incompatible cost evidence explicit.
- Added append-only per-stock-movement valuation snapshots and a backfill of current balances from existing stock/batch cost layers without mutating FIFO consumption history or posted COGS journals.
- Added RLS, rollback migration and a finance read API at `GET /finance/inventory-moving-average-costs`.

## Accounting boundaries
- Existing FIFO cost-layer consumption and FIFO-based POS/ecommerce COGS postings remain authoritative and unchanged.
- This moving-average engine is a valuation/read model; it does not silently switch the tenant's accounting policy or rewrite historical journals.
- Historical stock movements that lack cost layers remain visible as `partial`/`unavailable`; historical uncosted movement remediation and full stock-cost reconciliation remain open.

## Acceptance
- Added `scripts/p389-moving-average-cost-contract.test.mjs` and root `test:p389-moving-average-cost-contract` command.
- Source contract is authored but not executed here. PostgreSQL trigger order, migration/rollback, RLS, concurrency, TypeScript build and finance acceptance remain owner-deferred.
