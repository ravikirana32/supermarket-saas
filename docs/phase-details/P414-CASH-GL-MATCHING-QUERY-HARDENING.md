# P414 — Cash GL reconciliation SQL lock hardening

## Delivered
- Corrected P413 journal matching to lock the posted journal header in a standalone `SELECT ... FOR SHARE` query.
- Cash-on-hand journal-line aggregation now runs as a separate aggregate query without an illegal row-locking clause on a grouped result.
- Preserves posted-state, currency, exact single cash-line, amount and direction validation.
- Added a regression contract for the query shape.

## Validation
- Contract authored but not executed. PostgreSQL syntax, migration/RLS, concurrency and API acceptance remain owner-deferred.
