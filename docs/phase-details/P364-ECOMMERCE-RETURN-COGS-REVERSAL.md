# P364 — Ecommerce return COGS reversal and finance outbox backfill

## Delivered
- Confirmed ecommerce refunds post COGS reversal journals for restocked return lines at original weighted inventory issue cost, with landed-cost adjustments and currency conversion.
- Partial returns use cumulative quantity/cost allocation; each return line has an idempotent journal source.
- Finance reconciliation discovers confirmed refunds with restocked return lines missing COGS journals and queues one outbox item per refund, avoiding duplicate queue work for multi-line returns.
- Outbox source type is extended for commerce_return_cogs; the migration is sequenced as 042 to avoid colliding with the existing P363 GST outward register migration 041.

## Phase numbering note
The repository already had P363 for the GST outward sales register. The subsequent ecommerce return COGS source commit was also accidentally labeled P363; this roadmap assigns that work to P364 and continues at P365.

## Boundaries
- Ecommerce exchange replacement/price-difference settlement and non-restock disposal-loss accounting remain open.
- Local migrations/RLS/finance reconciliation/build/typecheck/tests remain owner-deferred.
