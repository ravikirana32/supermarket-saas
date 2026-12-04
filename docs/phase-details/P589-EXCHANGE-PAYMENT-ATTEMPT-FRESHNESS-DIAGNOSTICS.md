# P589 — Exchange payment attempt freshness diagnostics

## Delivered
- Added a stale-attempt count to exchange lifecycle reconciliation.
- Flags requesting/unknown attempts older than 15 minutes and ready payment links whose expiry has passed.
- Returns latest payment attempt status, expiry, update timestamp and last provider error.
- Store Admin displays stale/expired count and latest attempt diagnostics beside payment evidence.
- Diagnostics remain read-only; no new payment link is created automatically.

## Validation
- Focused source contract authored, not executed.
- PostgreSQL/query-plan, TypeScript/build, Store Admin browser and Razorpay sandbox acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
