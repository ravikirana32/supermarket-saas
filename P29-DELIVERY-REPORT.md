# P29 Delivery Report — Integrated Finance

**Status:** Source implementation delivered; runtime validation pending  
**Baseline:** P28 cumulative  
**Phase:** 29 / 30

## Delivered
- Tenant finance initialization with a locked functional currency and default chart of accounts.
- Fiscal periods (April–March default), draft journal editing, period close API blocked while drafts remain, and open-period posting guard.
- Double-entry journals with exact minor-unit debit/credit checks, store/warehouse dimensions, idempotent source references and immutable posted entries/lines.
- Reversal journals that preserve the original posted entry.
- POS bill and completed/paid commerce order source posting. POS tender amounts are checked against bill totals; ecommerce sales are posted only after completion/payment.
- Separate merchandise sales and delivery revenue accounts; CGST, SGST, IGST and cess output liabilities.
- Supplier invoice posting to expense/inventory, input GST and trade payable; partial/full supplier payments reduce payables.
- PSP settlement batches require confirmed non-cash source payment allocations whose gross total exactly matches the statement. Reconciliation posts bank net, processing fees, fee GST and clears PSP receivable.
- Warehouse valuation snapshots validate submitted variant quantities against current stock, compute value using integer minor-unit arithmetic and post inventory valuation adjustments.
- Effective-dated marketplace commission policies, per-child-order commission accruals and partial/full payouts.
- Trial balance, P&L/as-of balance-sheet summary and GST inward/outward summary APIs.
- P28 delivery service tax-code configuration and destination-state GST calculation; delivery tax is stored separately and included in checkout totals, customer fee preview and finance postings.

## Finance account defaults
Cash 1000; bank 1010; PSP clearing 1020; COD clearing 1030; receivables 1100; inventory 1200; input GST 1300/1310–1340; payables 2000; output GST 2100/2110–2140; marketplace payable 2200; revenue 4000/4010/4100; COGS/purchases/fees/delivery/shrinkage/general/commission expense 5000–5600.

## Important operating rules
- Call `POST /api/finance/initialize` once per tenant and select its functional currency. That currency cannot be changed by this endpoint later.
- All journal postings must use the tenant functional currency. FX conversion and multi-currency consolidation are not implemented.
- Create an open fiscal period covering the journal date before posting.
- POS source posting requires a posted bill and confirmed tenders equal to bill total.
- Commerce source posting requires completed and paid order.
- Non-zero delivery fees now require an active service tax code of type `services` and an effective tax rate for the destination state. Stores must configure this in delivery profile before taking fee-bearing delivery orders.
- Supplier invoice and valuation records are accounting imports; they do not create or mutate the underlying procurement/stock operational ledgers.
- Inventory valuation is an explicit snapshot/import, not an automatic FIFO cost layer or COGS engine.
- PSP settlement reconciliation is manual but source-allocation validated; no provider statement import or automatic matching exists.

## Not included
- Admin finance UI, automated event/outbox posting, full COGS/FIFO layers, customer refund accounting, supplier credit notes, partial PSP settlements, automated bank feeds, FX, statutory GST filing/e-invoicing/e-waybill and accounting package exports.
- Runtime database/API/security/native app verification.

## Gap changes
- Added GAP-200 through GAP-218. See `docs/open-gaps/MASTER-OPEN-GAPS-REGISTER.md`.
