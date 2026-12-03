# P363 — Ecommerce return COGS reversal and finance backfill

## Delivered
- Confirmed ecommerce refunds now post a separate COGS reversal journal for each restocked return line.
- Original ecommerce issue costs are resolved from costed inventory issue movements by order and variant, including landed-cost adjustments and currency conversion.
- Partial returns use cumulative quantity/cost allocation to avoid rounding drift across multiple return lines.
- Return-line journal source IDs are idempotent; a failed costing allocation keeps the finance outbox retryable instead of silently omitting the reversal.
- Finance posting reconciliation can discover historical confirmed, restocked return lines missing their COGS reversal journal.
- Extended the finance posting outbox source-type constraint for commerce_return_cogs.

## Boundaries
- Disposed/damaged returns are not credited back to inventory COGS; dedicated disposal-loss accounting remains.
- Ecommerce exchange replacement orders and price-difference settlement remain open. Local migration/RLS/finance reconciliation/build/typecheck/tests remain owner-deferred.
