# P487 — Seller reserve journal integrity monitoring

Date: 2026-12-04  
Section: F  
Status: Source delivered; API/build/PostgreSQL/RLS/browser acceptance pending  
Gap: GAP-182 remains PARTIAL

## Delivered
- Added a read-only platform endpoint `GET /api/platform/marketplace/seller-reserve-journal-integrity`.
- The endpoint checks held/released reserves for missing or unbalanced hold journals, confirmed release journals, and required historical 1010-to-1020 reclassification journals.
- Reserve, release, original journal and reclassification journal relationships are tenant-correlated.
- Query is bounded to 100 rows, supports currency and optional tenant filters, and requires `platform.marketplace.route.read`.
- Added a Superadmin Marketplace Route panel for reviewing flagged reserve journal integrity issues. The UI is explicitly read-only and does not post or repair accounting.
- Added a focused source contract.

## Validation
Contract authored: `backend/api/scripts/p487-marketplace-seller-reserve-journal-integrity-contract.test.mjs`.  
Suggested command: `node --test backend/api/scripts/p487-marketplace-seller-reserve-journal-integrity-contract.test.mjs`.  
Execution, API integration, PostgreSQL/RLS, query-plan/performance, TypeScript/build and browser acceptance were not run; owner-deferred.

## Gap status
GAP-182 remains PARTIAL for finance sign-off, Razorpay provider sandbox acceptance and runtime accounting validation. Read-only diagnostics do not close accounting exceptions or certify the ledger.
