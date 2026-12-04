# P488 — Seller reserve exception disposition and independent review

## Objective
Provide a governed, evidence-backed disposition path for the immutable marketplace seller reserve journal exceptions created by P484/P486.

## Delivered
- Added append-only resolution request and independent decision tables with forced RLS, platform read/manage policies and mutation-blocking triggers.
- Added a bounded read queue that combines original exception evidence with the latest proposal and decision.
- Added an MFA-protected, idempotent proposal endpoint for corrected, accepted-with-rationale and escalated dispositions.
- Corrected proposals must cite a balanced P486 cash-clearing reclassification journal for the same tenant and exact release request.
- Added an MFA-protected decision endpoint; the proposer cannot review their own request and a unique request decision prevents concurrent duplicate approvals.
- Added Superadmin exception queue, proposal and independent reviewer controls.
- Corrected P486 contract test file paths from the API scripts directory to repository-root database paths.

## Controls and limitations
- Original exception records and posted journal lines are not mutated.
- A governance decision is not proof of provider settlement, finance sign-off, or statutory/accounting acceptance.
- This phase does not automatically post journals, clear exceptions, or mark GAP-182 resolved.
- Local database migration, RLS, API, TypeScript/build, contract execution and browser acceptance were not run in this environment.

## Regression contracts
- P488 contract covers MFA/permission-gated routes, independent review, corrected journal source/accounting validation, append-only RLS migration and Superadmin controls.
- P486 contract path repair is source-authored only; neither contract is reported as executed.

## Gap status
- GAP-182 remains PARTIAL.
- Remaining: finance disposition and sign-off for real exception population, provider sandbox settlement verification, PostgreSQL/RLS/concurrency and API/UI runtime acceptance.
