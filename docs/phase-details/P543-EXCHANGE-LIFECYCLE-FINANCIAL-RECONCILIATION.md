# P543 — Exchange lifecycle financial reconciliation diagnostics

## Delivered
- Added a tenant-scoped, read-only finance reconciliation query across exchange quote, settlement, payment/refund confirmation, return inventory-accounting effects, COGS journals, replacement-sale journal, replacement fulfilment proof and orchestration state.
- Flags settlement amount/direction anomalies, settled customer-due/refund records without provider confirmation, non-final settlements, pending return COGS effects, invalid/unbalanced COGS journals, missing/invalid replacement-sale journals, missing delivery proof and failed accounting orchestration.
- Added a finance journal-read endpoint with a bounded result limit.
- The diagnostic does not mutate settlement, inventory or ledger state.

## Validation
- Source regression contract authored, not executed.
- SQL execution plan, PostgreSQL/RLS, API, TypeScript/build and finance acceptance remain owner-deferred.
- GAP-211 remains PARTIAL; diagnostic visibility is not lifecycle closure.
