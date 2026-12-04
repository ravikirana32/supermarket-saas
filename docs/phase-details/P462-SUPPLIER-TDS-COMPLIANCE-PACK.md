# P462 — Supplier TDS compliance preparation pack

Date: 2026-12-04  
Status: Source delivered; migration/runtime validation pending  
Section: F  
Gap: GAP-204 (remains PARTIAL)

## Delivered
- Added a date-bounded JSON compliance pack combining the audited supplier TDS withholding register CSV, effective-dated TDS rules, domestic masked PAN profiles and internal review status, foreign masked TIN/tax-form/treaty claim profiles, lower/nil certificates, encrypted certificate-document review status and TDS challan payment requests.
- Includes row counts, period, generation timestamp, limitations, embedded TDS register digest and SHA-256 over the exact JSON export.
- Records tenant, period, requester, filename, row counts and both digests in an immutable forced-RLS audit table.
- Exposed through a finance invoice-manage and recent-MFA endpoint and Store Admin download.

## Important limitation
This is a tax-advisor preparation pack, not Form 24Q/26Q or an official eTDS/FVU file. Internal PAN review and certificate evidence do not equal government issuer verification; payment records do not prove government challan/CIN verification; the pack is not submitted.

## Validation
- Focused source contract authored: `backend/api/scripts/p462-supplier-tds-compliance-pack-contract.test.mjs`.
- Contract execution, migration/rollback, PostgreSQL/RLS, TypeScript/build, API and browser download acceptance were not run; owner-deferred.

## Gap/status
GAP-204 remains PARTIAL. Government issuer verification, official eTDS/FVU generation/submission and statutory return acceptance remain outstanding. No count/status promotion.

## Next
P463 — continue TDS return data validation and filing integration readiness.
