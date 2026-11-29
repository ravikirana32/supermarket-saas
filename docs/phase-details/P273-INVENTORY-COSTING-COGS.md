# P273 — GRN FIFO Cost Capture and Automatic COGS

## Delivery status
Source implementation delivered; validation and broader valuation acceptance pending.

## Delivered
- GRN receipts linked to purchase-order lines capture PO unit price and currency as FIFO cost layers. Batch receipts seed the existing batch cost layer; non-batch receipts use new warehouse/location/variant cost layers.
- Non-batch issue, write-off and transfer-out movements consume FIFO layers under row locks. Any uncovered quantity is recorded as explicitly uncosted. Transfer-in carries forward source weighted cost.
- POS and ecommerce sales journal posting includes balanced debit COGS (5000) and credit inventory (1200) only when every linked issue quantity has complete same-currency cost evidence. Incomplete costing is deferred through the finance outbox; no guessed zero cost is posted.
- Added forced RLS, immutable layer identity, append-only consumption records, rollback migration and source contract test.

## Remaining scope
Weighted-average valuation roll-up, landed-cost and supplier-invoice variance allocation, opening-stock cost intake/backfill, return/exchange COGS reversal, and local migration/RLS/concurrency/POS/ecommerce runtime acceptance remain open.

## Validation boundary
The source contract test is authored and wired into the quality-gates workflow, but not executed. GitHub Actions remain manually disabled. No TypeScript build, migration apply/rollback or runtime acceptance is claimed.
