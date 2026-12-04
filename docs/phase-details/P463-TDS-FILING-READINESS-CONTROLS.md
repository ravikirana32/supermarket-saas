# P463 — Supplier TDS filing-readiness controls

Date: 2026-12-04  
Status: Source delivered; runtime validation pending  
Section: F  
Gap: GAP-204 (remains PARTIAL)

## Delivered
- Strengthened the existing date-bounded TDS readiness scan with liability-account existence/type/active checks, effective-dated rule section/date consistency and lower/nil certificate verification/validity checks at the payment date.
- Added current outstanding TDS liability balances from posted supplier-payment and TDS settlement journals.
- Added count of approved TDS challan payments still unmatched to imported bank statements.
- Store Admin now includes remittance readiness alongside line-level data issues.

## Important limitation
These are internal data-integrity and remittance controls only. PAN/certificate review is not government issuer verification; bank statement matching is not challan/CIN verification; no Form 24Q/26Q or eTDS/FVU filing is generated or submitted.

## Validation
- Focused source contract authored: `backend/api/scripts/p463-tds-filing-readiness-controls-contract.test.mjs`.
- Contract execution, TypeScript/build, PostgreSQL/RLS, API and browser acceptance were not run; owner-deferred.

## Gap/status
GAP-204 remains PARTIAL. Government issuer verification, official eTDS/FVU generation/submission and statutory return acceptance remain outstanding. No count/status promotion.

## Next
P464 — continue TDS statutory data preparation and official provider integration readiness.
