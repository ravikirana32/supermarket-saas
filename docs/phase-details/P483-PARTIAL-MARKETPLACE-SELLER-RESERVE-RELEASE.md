# P483 — Partial marketplace seller reserve releases

Date: 2026-12-04  
Status: Source delivered; runtime validation pending  
Section: F  
Gap: GAP-182 remains PARTIAL

## Delivered
- Added cumulative released and pending release amounts to each seller reserve, preserving the original reserve total and calculating remaining available release.
- Removed the one-release-per-reserve restriction and added idempotent partial release requests with explicit amount and client idempotency key.
- A reserve portion is reserved transactionally at request time; only one unresolved request per reserve is allowed at a time. A later portion can be requested after the previous transfer is confirmed or the request is rejected/definitively failed.
- Confirmed provider transfers and netted-only recovery consume only the requested portion. The reserve remains held until the cumulative released amount reaches the full reserve amount.
- Definitive provider failure and independent request rejection release the pending reservation; ambiguous/unknown provider outcomes retain the reservation pending reconciliation.
- Added independent rejection with recent MFA, cumulative reserve ledger balances, Superadmin partial/full release UI, and a guarded rollback that refuses to run after partial/multiple releases.
- Added focused source contract coverage in `backend/api/scripts/p483-marketplace-partial-seller-reserve-release-contract.test.mjs`.

## Scope boundary
- GAP-182 remains PARTIAL: accounting journal mapping, provider sandbox acceptance, finance sign-off and runtime/database acceptance remain outstanding.
- No Razorpay transfer is claimed as executed in this environment.

## Validation
- Contract test authored, not executed.
- Migration/rollback, PostgreSQL/concurrency, TypeScript/build, Razorpay sandbox, API/browser and finance sign-off remain owner-deferred.
- GitHub Actions remain disabled by the repository owner.

## Gap/status
GAP-182 remains PARTIAL. Partial reserve source functionality is implemented, but this phase does not close accounting or provider acceptance requirements. No global gap-count/status promotion.

## Next
P484 — implement accounting journal mapping for partial reserve release, receivable netting and provider transfer outcomes.
