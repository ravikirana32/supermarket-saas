# P323 — Supplier credit notes and AP reconciliation

## Delivered
- MFA-protected supplier credit note creation against a posted supplier invoice and its explicit P322 accepted-GRN match evidence.
- Credit quantities are capped by matched GRN quantities; taxable value derives from matched invoice unit price, not caller-supplied money values.
- Original invoice line expense/asset accounts and recoverable GST accounts are reversed; supplier payable is debited and any amount beyond outstanding AP is classified as supplier advance.
- Uses the original invoice functional-currency exchange-rate snapshot; creates a balanced posted journal.
- Idempotency fingerprint, tenant RLS, immutable credit-note evidence and read API.
- Supplier invoice payment calculation now subtracts posted credit notes from both invoice-currency due and functional-currency carrying AP, preventing overpayment after credit issuance.

## API
- POST /api/finance/supplier-invoices/:invoiceId/credit-notes
- GET /api/finance/supplier-invoices/:invoiceId/credit-notes

## Remaining
Supplier debit notes, TDS, approval workflow, full tax/legal certification and deferred local PostgreSQL/RLS/concurrency/build/test acceptance remain open.
