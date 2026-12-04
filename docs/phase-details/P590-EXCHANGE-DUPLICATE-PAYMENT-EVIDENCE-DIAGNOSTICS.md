# P590 — Historical duplicate exchange payment evidence diagnostics

## Delivered
- Exchange lifecycle reconciliation detects confirmed provider references reused by another confirmed attempt in the same tenant.
- Detects more than one confirmed payment attempt within a settlement.
- Store Admin displays duplicate provider reference and confirmed attempt counts.
- Diagnostics help identify historical records that must be reviewed before P588 uniqueness indexes can be applied.
- No payment records or immutable events are modified.

## Validation
- Focused source contract authored, not executed.
- PostgreSQL/query-plan, migration, API/build/browser and finance/provider acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
