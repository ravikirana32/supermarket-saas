# P284 — Inventory Costing, Landed Costs and Return COGS

**Status:** Source implementation delivered; local inventory/accounting acceptance pending

## Delivered
- Extends weighted-average inventory valuation across both non-batch stock and batch FIFO layers, including unconsumed cost adjustments and effective-dated conversion into functional currency.
- Adds opening stock cost seeding with idempotent document references, exact on-hand quantity checks, source cost layers and an opening inventory/equity journal.
- Adds landed-cost allocation documents with explicit per-layer allocations. Cost adjustments are consumed proportionally as stock leaves FIFO layers, so inventory valuation and subsequent COGS include freight/insurance/duty/handling.
- Adds supplier invoice line-to-PO matching, received-quantity controls, unit-price variance calculation and variance application. Remaining variance is capitalized into cost layers; consumed-stock variance is reclassified to COGS; negative variances reduce carrying values with non-negative inventory guardrails.
- Adds POS return COGS reversal journals at original cost, including landed-cost allocations, for exchange returns, customer credit notes and confirmed refunds. Return cost layers retain the landed-cost component.
- Adds tenant RLS migration/rollback, permission-gated APIs, Store Admin workflows, source contract and runbook.

## Deferred
PostgreSQL trigger/RLS execution, multi-layer concurrency, accounting/tax acceptance, typecheck/build and browser/runtime validation remain deferred.
