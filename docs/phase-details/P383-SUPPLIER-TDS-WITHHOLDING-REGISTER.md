# P383 — Supplier TDS withholding register export

## Delivered
- Added a tenant-scoped supplier TDS CSV register for a bounded date range (maximum 366 days), with optional supplier and TDS-section filters.
- Includes payment/invoice/supplier references, masked PAN, legal-entity type, section, effective basis-point rate, taxable base, TDS amount, currency, certificate reference and posted journal ID.
- Includes nil-rate certificate payments because the taxable base is retained even when TDS amount is zero.
- Enforces a 50,000-row cap, CSV formula-injection protection, SHA-256 digest and immutable export audit record.
- Export requires finance invoice-management permission and recent MFA. PAN is never decrypted or exposed in the export.

## API
GET /finance/supplier-tds-register.csv?fromDate=YYYY-MM-DD&toDate=YYYY-MM-DD[&sectionCode=...][&supplierId=...]

## Boundaries
- This is an accountant-ready withholding register, not an official eTDS return/FVU file and not a filing-provider submission.
- GAP-204 remains PARTIAL for government issuer verification, document upload/storage, statutory return preparation/filing and three-way exception resolution.
- Local migration/RLS, API, CSV, TypeScript/build and browser acceptance remain owner-deferred.

## Acceptance
- Added focused P383 source contract tests; authored but not executed here.
