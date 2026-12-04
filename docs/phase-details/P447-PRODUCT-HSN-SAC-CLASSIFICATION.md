# P447 — Product HSN/SAC classification and sales snapshots

Date: 2026-12-04  
Status: Source delivered; migration/runtime validation pending  
Section: F  
Gap: GAP-203 (remains PARTIAL)

## Delivered
- Added optional format-validated 4/6/8-digit HSN/SAC classification to tenant catalogue products.
- Product creation, JSON bulk import, CSV import/export and product listing carry the classification.
- Added a recent-MFA and catalogue-update-permission protected product HSN/SAC maintenance endpoint with immutable audit event.
- Pricing quotes now carry the product classification into POS bill-line and ecommerce order-line snapshots. Existing historical lines remain nullable/unclassified; future product edits do not rewrite historical transactions.
- GST sales accounting export includes the snapshotted HSN/SAC code. The outward rate-wise report now groups by HSN/SAC code as well as source and tax-component rates, preserving unclassified legacy rows as a separate null group.
- Added migration `202612040038-product-hsn-sac-classification-snapshots.sql` and focused source contract coverage.

## Validation
- Focused source contract authored: `backend/api/scripts/p447-product-hsn-sac-snapshot-contract.test.mjs`.
- Contract execution, migration/rollback, TypeScript/build, POS/ecommerce API, PostgreSQL/RLS and browser acceptance were not run; owner-deferred.

## Gap/status
GAP-203 remains PARTIAL. Existing historical rows require governed backfill; HSN/SAC values require tax-owner verification; statutory HSN summary thresholds/format, credit/debit note and return adjustments, reverse charge and official GSTR filing remain outstanding. No global count/status promotion.

## Next
P448 — continue GST return preparation, historical classification coverage and reconciliation.
