# P557 — Exchange fulfilment tracking metadata completion

## Delivered
- Completed the exchange fulfilment detail response contract by returning carrier code, tracking code and dispatched timestamp.
- These fields are consumed by the P555 Store Admin Exchanges workbench for carrier booking and tracking visibility.
- Added a source regression contract that asserts the exact fields and their use by the UI.
- No ledger, inventory or fulfilment transition logic changed.

## Validation
- Contract authored, not executed.
- Store Admin typecheck/build/browser, PostgreSQL/RLS and carrier sandbox acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
