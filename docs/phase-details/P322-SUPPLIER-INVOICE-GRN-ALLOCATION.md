# P322 — Supplier invoice GRN-level allocation

## Delivered
- Added MFA-protected API to allocate a posted supplier invoice line to a completed purchase-order goods-receipt line.
- Requires same tenant, supplier, currency and PO linkage; receipt must be completed.
- Uses accepted quantity for quality-controlled receipts and received quantity for receipts without quality inspection.
- Prevents cumulative allocations from exceeding accepted receipt quantity or declared invoice quantity.
- Stores immutable match evidence in the existing tenant-scoped `procurement.supplier_invoice_receipt_matches` table; it does not mutate the immutable posted invoice ledger lines.
- Adds idempotency fingerprints, exact P321 arithmetic for PO/invoice price variance, and read API for receipt-level allocations.

## API
- POST /api/finance/supplier-invoice-lines/:lineId/grn-match
- GET /api/finance/supplier-invoice-lines/:lineId/grn-matches

## Remaining
Supplier credit/debit notes, TDS, approval workflows, complete three-way matching exception resolution and local runtime/database acceptance remain open. The P322 source contract tests are authored but not executed.
