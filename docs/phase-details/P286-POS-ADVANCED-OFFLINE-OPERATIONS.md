# P286 — POS Advanced Workflows and Offline Operations

## Delivered at source level
- Electron POS exports server-returned receipts to a user-selected A4 PDF using a hidden sandboxed BrowserWindow and Electron printToPDF.
- PDF includes registered store address/GSTIN, invoice/customer references, item SKU/quantity/taxable/GST/total values, tender method/provider/status, subtotal/discount/tax/paid/balance totals.
- Only an authoritative bill status of posted is labelled FINAL TAX INVOICE. Pending-payment bills are explicitly marked not final.
- Added narrow preload IPC, trusted-sender validation, renderer action and PDF export contract tests.
- Existing offline cash sales remain provisional until server-side snapshot, cash-shift, price/tax and stock checks pass. Existing exchange settlement and payment recovery remain authoritative.

## Validation
Typecheck, Electron build/package, PDF generation, file-dialog, file permissions, tax/legal review, offline multi-terminal concurrency and browser/device acceptance were not run.
