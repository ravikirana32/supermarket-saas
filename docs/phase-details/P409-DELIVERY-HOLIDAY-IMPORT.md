# P409 — Bulk delivery holiday and closure import

## Delivered
- Added a store-scoped bulk holiday import endpoint for up to 500 full-day closure dates per request.
- Validates ISO dates, rejects duplicate dates in a single import and performs idempotent tenant/store/date upserts with a reason and actor evidence.
- Recurring delivery slot generation already excludes the blackout-date table, so imported holidays automatically suppress generated slots for those dates.
- Added a Store Admin JSON import workbench with created/updated/imported counts and refreshed closure list.

## Boundaries
- This phase imports full-day closures only. Partial-day closures, special-hours overrides, recurring exception templates and external holiday-provider feeds remain follow-up work.
- Local API/database, timezone/DST, concurrency, build/typecheck and browser acceptance remain owner-deferred.

## Acceptance
- Added scripts/p409-delivery-holiday-import-contract.test.mjs and a root test command. The contract is authored but not executed in this environment.
