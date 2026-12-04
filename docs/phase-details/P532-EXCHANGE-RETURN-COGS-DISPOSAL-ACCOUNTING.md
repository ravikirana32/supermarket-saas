# P532 — Ecommerce exchange return COGS and disposal accounting

## Delivered
- Added a finance-controlled, MFA-protected posting operation for completed exchange inspection effects.
- Posting requires the exchange inspection to be complete and its price-difference settlement to be settled.
- Restocked lines debit inventory asset (1200); disposed lines debit inventory shrinkage (5400); both credit original COGS (5000).
- Original cost is derived from the ecommerce order's inventory issue cost and allocated cumulatively across prior confirmed returns and previously accounted exchanges.
- Chronology checks block posting while an earlier exchange effect for the same order/variant remains unaccounted.
- Each inspection line uses a distinct journal source identity; effect accounting status and journal reference are persisted.

## Validation
- Focused source contract authored, not executed.
- PostgreSQL/RLS, finance journal integration, historical cost allocation, migration/rollback, TypeScript/build and finance acceptance remain owner-deferred.
- GAP-211 remains PARTIAL; customer payment/refund provider execution and replacement fulfilment remain open.
