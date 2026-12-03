# P361 — Audited accounting export packs

## Delivered
- Added a finance export endpoint protected by finance journal-read permission and recent MFA.
- Packs: trial balance, posted journal register, Tally XML journal vouchers, normalized Zoho journal CSV, GST purchase register, TDS deduction register and provider settlement register.
- CSV output protects against spreadsheet formula injection; XML values are escaped.
- Tally export requires an explicit company name and INR journal currency.
- Every export records pack, date range, row count, format, creator and SHA-256 in an append-only tenant-scoped audit table; response includes filename, hash and row count.
- Date range is bounded to 366 days and exports are capped at 50,000 rows.

## Boundaries
- Tally/Zoho exports are file-based; they are not live API integrations and have not been certified against a customer's installed accounting product/version.
- GST purchase and TDS registers are provided; GST sales/return files, e-invoice/e-way bill provider submission and statutory filing workflows remain.
- Local migration/RLS, Tally/Zoho import acceptance, tax reconciliation, build/typecheck/tests and browser download validation remain owner-deferred.
