# P444 — Supplier TDS filing data-readiness preflight

Date: 2026-12-04  
Status: Source delivered; runtime validation pending  
Section: F  
Gap: GAP-204 (remains PARTIAL)

## Delivered
- Added a finance-permission and recent-MFA protected, tenant-scoped TDS filing-readiness endpoint for a bounded date range.
- The scan reports missing TDS section, missing or not finance-accepted supplier PAN profile, missing PAN holder classification and missing TDS payment journal evidence.
- The scan is capped at 5,000 rows and returns issue counts plus a bounded sample of affected payment records.
- No PAN value, ciphertext or PAN HMAC is returned.
- Store Admin now exposes a readiness summary and issue details beside the audited TDS CSV export.
- The response and UI explicitly identify this as internal data-completeness diagnostics only, not statutory validation, government issuer verification or eTDS/FVU filing.

## Validation
- Focused source contract authored: `backend/api/scripts/p444-supplier-tds-filing-readiness-contract.test.mjs`.
- Contract execution, TypeScript/build, PostgreSQL/RLS, API and browser acceptance were not run; owner-deferred.

## Gap/status
GAP-204 remains PARTIAL. No gap-count or status promotion. Real government verification, statutory file generation against an approved current schema, FVU validation and official submission still require authorized provider access and verified external acceptance.

## Next
P445 — continue the supplier statutory compliance workflow while keeping provider-dependent filing explicitly gated.
