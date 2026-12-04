# P514 — Customer partial-return selector and legacy scope backfill

## Delivered
- Added an authenticated customer-owned returnable-line lookup returning ordered quantity and remaining quantity after active/closed prior return reservations.
- Added a storefront partial-return selector using order line number and quantity syntax; customers may omit lines or choose a smaller quantity. API validation remains authoritative for ownership, line membership, remaining scope and quantity precision.
- Guest storefront submissions retain the safe full-order default until the guest returnable-lines endpoint is added.
- Added migration backfill for P512-era return requests without P513 line scope: completed inspections backfill their final inspected line quantities; requests without a completion conservatively reserve all order lines.
- Updated reservation semantics so closed return requests continue consuming returned quantity; only rejected requests release scope.
- Added a rollback that removes legacy backfill rows while restoring the original append-only trigger.

## Validation
- Focused source contract authored, not executed.
- Migration/rollback, PostgreSQL/RLS, API, TypeScript/build and browser acceptance remain owner-deferred.
- GAP-211 remains PARTIAL; refund amount valuation, POD correlation and guest partial-return selector remain open.
