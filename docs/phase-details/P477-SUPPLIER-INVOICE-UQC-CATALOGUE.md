# P477 — Supplier invoice UQC capture and purchase catalogue reconciliation

Date: 2026-12-04  
Status: Source delivered; runtime validation pending  
Section: F  
Gap: GAP-203 remains PARTIAL

## Delivered
- Added optional validated UQC snapshot to supplier invoice lines, with migration, strict API validation, server-side normalization and Store Admin JSON entry.
- Supplier purchase HSN/SAC summary now groups by UQC.
- Added date-bounded supplier invoice HSN/SAC/UQC comparison against the approved tenant catalogue, including missing code, unmapped code, catalogue UQC missing, invoice UQC missing, mismatch and configured match counts.
- Exposed the purchase catalogue validation report in Store Admin and included it in the audited GST preparation pack with a warning when source classification needs review.
- Added forced migration column constraints and focused source contract coverage in `backend/api/scripts/p477-supplier-invoice-uqc-catalogue-contract.test.mjs`.

## Scope boundary
- Supplier-provided HSN/SAC/UQC remains evidence entered from supplier documents and must be independently reconciled against a source-backed tenant catalogue.
- This is not official GSTN/CBIC validation, does not establish ITC eligibility, and does not change statutory tax calculations.

## Validation
- Contract test authored, not executed.
- Migration/rollback, TypeScript/build, PostgreSQL/RLS/query plan, API, browser and supplier-data acceptance remain owner-deferred.
- GitHub Actions remain disabled by the repository owner.

## Gap/status
GAP-203 remains PARTIAL. Official classification/UQC validity, statutory return validation, provider/GSTN acceptance and filing remain outstanding. No global gap-count/status promotion.

## Next
P478 — continue GSTR-1/GSTR-3B return preparation completeness and safe source-data reconciliation.
