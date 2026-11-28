# P29 — Integrated Finance

## Objective
Provide a tenant-scoped, double-entry accounting foundation for supermarket POS, ecommerce, marketplace, supplier purchasing, payment settlements, inventory valuation and GST reporting. Operational ledgers remain the source of truth; finance posts accounting journals that reference those source records.

## Migration
Apply after P28:
`database/migrations/202611250024-integrated-finance.sql`

The migration creates the `finance` schema, tenant functional-currency settings, chart of accounts, fiscal periods, immutable posted journals, supplier invoices/payments, PSP settlement batches and allocations, inventory valuation snapshots, marketplace commission policies/accruals/payouts, tenant RLS and posting guards. It also extends delivery profiles/orders with delivery GST classification and component snapshots.

## Finance initialization
- `POST /api/finance/initialize` with `currencyCode` (default INR) creates the standard chart of accounts and current Indian fiscal year (April–March).
- Functional currency is locked after initialization. Journals, settlements, inventory valuation and source postings must use this currency.
- Multi-currency transaction conversion/FX gains, losses and settlement FX are not implemented. Stores using a different currency cannot post into the tenant ledger until FX support is added.
- `GET /api/finance/settings`, `GET /api/finance/accounts`, `POST /api/finance/accounts`.
- Fiscal periods: `GET/POST /api/finance/fiscal-periods`, `POST /api/finance/fiscal-periods/:periodId/close`. Period close is blocked while draft journals remain in the period.

## Chart of accounts
Default accounts include:
- Assets: cash, bank, PSP clearing, COD clearing, trade receivables, inventory, input GST and supplier advances.
- Liabilities: supplier payables, output GST, marketplace commission payable and customer refunds payable.
- Equity: capital and retained earnings.
- Revenue: merchandise sales, delivery revenue and marketplace commission income.
- Expenses: COGS, purchases/stock adjustments, payment processing fees, delivery operations, shrinkage, general expenses and marketplace commission expense.

Custom tenant accounts can be added. Account code and normal balance are tenant-defined; account mapping automation and approval workflows remain future work.

## Double-entry journal engine
- `POST /api/finance/journals` creates a draft journal using account codes and optional store/warehouse dimensions.
- `PATCH /api/finance/journals/:journalId` edits a draft journal; posted journals cannot be edited.
- `POST /api/finance/journals/:journalId/post` posts a journal.
- `GET /api/finance/journals` and `GET /api/finance/journals/:journalId` read journals.
- `POST /api/finance/journals/:journalId/reverse` creates an opposite-side reversal journal with a link to the original. The original posted journal remains immutable.
- Debits and credits must balance, each line must contain exactly one positive side, all accounts must be active, and the journal date must fall within an open fiscal period.
- Database guards reject mutation of posted journals and their lines. Tenant RLS applies to every finance ledger table.

## Operational source posting
`POST /api/finance/source-postings` accepts:
- `pos_bill`: source bill must already be posted and its confirmed tender totals must equal the bill total.
- `commerce_order`: source order must be completed and paid.

Posting is idempotent by tenant/source type/source ID. POS cash tenders debit cash; card/UPI/external tenders debit PSP clearing. COD ecommerce sales debit a dedicated COD clearing asset; online payments debit PSP clearing. COD remittance is cleared to bank/cash through a controlled journal. Merchandise revenue, delivery revenue and GST liabilities are credited separately. Output GST is split into CGST, SGST, IGST and cess ledgers using the source tax snapshots.

Source posting is an explicit authenticated finance operation in this phase. It is not yet automatically emitted from POS/order lifecycle transactions through an outbox worker; this is tracked as GAP-201/GAP-214.

## GST and delivery fee tax
- Supplier invoice line tax can be stored as CGST/SGST/IGST/cess components or as unclassified input GST.
- `GET /api/finance/reports/gst-summary?from=&to=&storeId=` returns outward taxable value and output tax components, inward taxable value/input tax components, unclassified input tax and net tax payable.
- P28 delivery profiles now accept `deliveryTaxCodeId`. The selected tax code must be active and have `supply_type='services'`.
- When a delivery fee is non-zero, the store must configure a delivery service tax code and an effective destination-state tax rate. The backend calculates the service GST as an additional charge, splits CGST/SGST or IGST plus cess, stores the breakdown on the order/delivery, and includes it in checkout and finance posting.
- Free delivery with zero fee does not require a delivery tax code.
- GST summary is an operational reconciliation summary, not a statutory GSTR-1/3B filing. HSN/SAC, place-of-supply return formats, e-invoicing, e-way bills, reverse charge and filing integrations remain open.

## Supplier invoices and payments
- `POST/GET /api/finance/supplier-invoices` records supplier invoice lines against an expense or inventory account and posts input GST and trade payable journals.
- Optional warehouse assignment gives the invoice store/warehouse reporting dimensions.
- `POST /api/finance/supplier-invoices/:invoiceId/payments` records idempotent partial/full payments against a tenant asset account and reduces trade payables.
- Invoice and payment journals are linked to immutable source records.
- Purchase-order/GRN three-way matching, landed cost allocation, supplier credit notes, debit notes, TDS and payment approval are not implemented.

## PSP settlement reconciliation
- `POST/GET /api/finance/settlements` records a provider settlement batch and requires explicit allocations to confirmed non-cash POS tenders or confirmed ecommerce order payments.
- Allocated source gross amounts must exactly equal the provider gross.
- Fee, fee GST and net payout are recorded; `POST /api/finance/settlements/:batchId/reconcile` posts bank net + processing fee + input GST against PSP clearing.
- Settlement source allocations are unique, append-only and tenant-scoped.
- Partial settlement allocations, provider statement file ingestion, automatic matching, chargeback/dispute reconciliation and automated bank feeds remain open.

## Inventory valuation
- `POST /api/finance/inventory-valuations` imports a warehouse valuation snapshot with weighted-average, FIFO-import or manual method metadata.
- Every submitted variant and quantity must exactly match current warehouse on-hand balances; currency must match both store and tenant functional currency.
- Value is calculated using integer minor-unit arithmetic and three-decimal stock quantities.
- The snapshot is compared with the warehouse-scoped inventory GL balance and posts the valuation adjustment to inventory and purchases/stock adjustment or inventory shrinkage.
- This is a controlled valuation import/adjustment, not a live FIFO cost-layer engine. GRN cost capture, landed costs, FIFO layer depletion, automatic COGS at POS/ecommerce fulfilment and stock-cost reconciliation remain open.

## Marketplace commission accounting
- Store-level commission policies are effective-dated and cannot overlap.
- `POST /api/finance/marketplace-commissions/:orderId/accrue` accrues a commission only for a completed, paid marketplace child order, based on merchandise subtotal (excluding tax and delivery).
- Commission expense and commission payable are journaled per tenant/store child order.
- `GET /api/finance/marketplace-commissions` lists accrued and outstanding commission.
- `POST /api/finance/marketplace-commissions/:commissionId/payments` posts idempotent partial/full payouts against an asset account.
- Consolidated platform-side commission income and cross-tenant settlement are not included.

## Reports
- `GET /api/finance/reports/trial-balance?from=&to=&storeId=`
- `GET /api/finance/reports/financial-summary?from=&to=&storeId=` returns period P&L plus as-of balance sheet and a balance check.
- `GET /api/finance/reports/gst-summary?from=&to=&storeId=`
- Reports use one tenant functional currency; no FX consolidation is performed.

## Deliberate scope limits
- Finance is API-first because the current repository has no admin web application. A role-aware finance dashboard, journal editor, supplier invoice screen, settlement reconciliation workspace and report exports remain future work.
- Source journals are manually initiated through finance APIs, not automatically posted by POS/order event outbox consumers.
- No dedicated customer refund/return accounting workflow, supplier credit note, bank statement import, accounting package export, statutory GST filing, payroll or fixed-asset depreciation.
- Inventory cost valuation is a controlled snapshot/import; no automatic FIFO cost flow or COGS.
- No multi-currency ledger/FX. The tenant functional currency is locked at initialization.
- Runtime PostgreSQL migration, RLS, journal posting, GST, supplier invoice, settlement concurrency, reversal and native app tests remain pending.
