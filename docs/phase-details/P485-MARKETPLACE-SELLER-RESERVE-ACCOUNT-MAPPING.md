# P485 — Marketplace seller reserve account mapping alignment

Date: 2026-12-04  
Status: Source delivered; runtime/accounting acceptance pending  
Section: F  
Gap: GAP-182 (remains PARTIAL)

## Delivered
- Aligned live seller reserve payout-accrual and confirmed-release cash journal lines to the platform's established `1010-PAYMENT-CLEARING` account.
- Removed the unseeded/inconsistent `1020-MARKETPLACE-SELLER-CASH-CLEARING` reference from the live reserve path.
- Kept the seller payout payable, reserve payable and dispute recovery receivable mappings intact.
- Added a source contract comparing live reserve postings, the established platform payment-clearing mapping and the P484 historical reserve-journal backfill.

## Validation
- Contract authored: `backend/api/scripts/p485-marketplace-seller-reserve-account-mapping-contract.test.mjs`.
- Test execution, PostgreSQL migration/rollback, journal balance/account existence, concurrency, TypeScript/build and Superadmin acceptance were not run; owner-deferred.
- No live Razorpay provider action was performed.

## Gap/status
GAP-182 remains PARTIAL. This phase corrects an internal source mapping inconsistency; it does not certify finance sign-off, provider sandbox acceptance or runtime accounting behavior. No global gap count or status promotion is made.

## Next
P486 — continue seller reserve journal integrity and exception remediation, preserving the partial-release lifecycle and provider safeguards.
