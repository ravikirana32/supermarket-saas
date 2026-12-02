# P284 Inventory Costing and Landed Cost Runbook

1. Apply `database/migrations/202612020224-inventory-costing-variance.sql` after P283.
2. Before seeding opening stock, verify each warehouse/location/variant (and batch where applicable) has an accurate on-hand quantity and no active cost layer. Use unique documentReference and exact quantity/unitCostMinor lines.
3. Opening cost seeding creates stock/batch cost layers and a journal debiting Inventory (1200) and crediting Opening Equity (3100). The journal uses the effective FX rate when the layer currency differs from functional currency.
4. Record a landed-cost document after its supplier invoice/charge is approved. Allocate the full positive total to specific remaining stock/batch cost layers. Each layer's currency must match the document currency. The service creates adjustment records and a journal capitalizing the cost from Purchases (5100) to Inventory (1200).
5. Cost consumption triggers allocate each layer adjustment proportionally as the related FIFO layer is consumed. COGS journals include the allocated cost; remaining inventory valuation includes only the unconsumed adjustment balance.
6. Match a posted supplier invoice line to its received purchase-order line. Quantity cannot exceed received quantity across invoice matches. The line's taxable value must equal quantity × invoice unit price. Review the computed price variance.
7. Apply the matched variance once. Positive variance is split between remaining inventory and already-consumed COGS; negative variance reduces both and is rejected if it would drive a remaining layer below zero. The journal reclassifies the variance from the original expense account.
8. Post weighted-average inventory valuation for a warehouse/date. The calculation aggregates batch and non-batch layers plus remaining adjustments and converts foreign layer currencies to functional currency using effective rates.
9. POS exchange returns, credit notes and confirmed refunds now post a separate idempotent COGS reversal for returned stock at original issue cost, including landed-cost allocations. Ensure original sale cost was fully costed before returns.
10. All opening cost, landed cost, supplier variance and inventory valuation mutations require the relevant finance permission and recent MFA.

No migration, trigger, browser or accounting acceptance was executed in this environment. Validate PostgreSQL trigger order, tenant RLS, cost-layer concurrency and journal balances locally before production use.
