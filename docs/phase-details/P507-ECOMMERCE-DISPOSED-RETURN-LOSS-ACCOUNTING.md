# P507 — Ecommerce disposed-return loss accounting

## Delivered
- Extended confirmed ecommerce refund accounting to process both restocked and disposed return inspection lines.
- Restocked goods debit inventory asset 1200 and credit original COGS 5000.
- Non-saleable disposed goods debit inventory shrinkage expense 5400 and credit original COGS 5000, reclassifying the original cost rather than adding a duplicate expense.
- Uses the existing original ecommerce weighted issue-cost calculation, cumulative returned-quantity allocation and per-return-line journal source identity/idempotency.
- Disposal continues not to mutate saleable inventory.

## Validation
- Focused source regression contract authored, not executed.
- PostgreSQL/RLS/concurrency, finance journal integration, API/build and POS/browser acceptance remain owner-deferred.
- GAP-211 remains PARTIAL for exchange replacement/price-difference settlement and full return/POD lifecycle convergence.
