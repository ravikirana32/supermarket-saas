# P486 — Historical marketplace seller reserve cash-clearing reconciliation

Date: 2026-12-04  
Section: F  
Status: Source delivered; migration/runtime/finance acceptance pending  
Gap: GAP-182 remains PARTIAL

## Finding
The P066 historical reserve-release backfill credited confirmed release cash to `1010-PAYMENT-CLEARING`, while P484/P485 established and preserved `1020-MARKETPLACE-SELLER-CASH-CLEARING` for marketplace seller funds. New live reserve accrual/release postings already use the dedicated marketplace account.

## Delivered
- Added migration `202612040067-marketplace-seller-reserve-cash-clearing-reclassification.sql`.
- For confirmed historical releases with an exact legacy 1010 credit, create a separate balanced journal: debit 1010 and credit 1020 for the exact release amount.
- Tenant-correlate reserve, release and journal references.
- Prevent duplicate reclassification through a stable source type/source ID and conflict guards.
- Never mutate or delete original posted journal entries or lines.
- Record ambiguous/mismatched historical clearing amounts as explicit finance exceptions.
- Add a guarded rollback that refuses to remove posted reclassification or exception evidence.
- Add focused source contract coverage.

## Validation
Contract authored: `backend/api/scripts/p486-marketplace-seller-reserve-cash-clearing-reclassification-contract.test.mjs`.  
Suggested command: `node --test backend/api/scripts/p486-marketplace-seller-reserve-cash-clearing-reclassification-contract.test.mjs`.  
Execution, PostgreSQL migration/rollback, RLS, journal-balance verification, concurrency, TypeScript/build, provider sandbox and finance sign-off were not run; owner-deferred.

## Gap status
GAP-182 remains PARTIAL. This corrects one historical accounting classification defect; it does not certify the marketplace reserve ledger, provider settlement, finance sign-off or production acceptance.