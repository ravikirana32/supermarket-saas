# P509 — Return COGS chronology and cumulative allocation safety

## Delivered
- Blocks posting a later return COGS/disposal reclassification while an earlier processed return for the same order/variant has no confirmed refund, avoiding chronological cost allocation drift.
- Cumulative prior quantity now includes earlier confirmed processed returns even when the rounded cost delta was zero and no journal was created.
- Cumulative prior cost reads posted credit-to-COGS lines from both restock COGS reversal and disposal-loss reclassification journals.
- Preserves per-return-line journal identity and existing source immutability.

## Validation
- Focused source regression contract authored, not executed.
- PostgreSQL query-plan/locking, finance journal integration, API/build/POS/browser acceptance remain owner-deferred.
- GAP-211 remains PARTIAL for exchange price-difference settlement and full return/POD lifecycle convergence.
