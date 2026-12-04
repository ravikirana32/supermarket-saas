# P379 — Multi-store delivery fee and GST aggregation

## Delivered
- Marketplace preflight retains each origin store's delivery fee, taxable base, GST components, distance, service-zone match and selected slot.
- Each store's fee and tax are converted into the parent settlement currency using the same FX snapshot used for parent settlement allocation.
- A parent-level summary stores per-store values and aggregate fee, tax and total delivery charge in settlement currency.
- Marketplace parent order list/detail responses expose the summary. Customer mobile order detail shows the combined delivery charge and each store's local fee/GST alongside its settlement-currency equivalent.

## Boundaries
- This is a preflight quote snapshot; child checkout repeats the authoritative quote and the child order remains the source of final charged totals.
- Shared cross-store slot-capacity reservation, single-courier dispatch, shared tracking and route/ETA remain outstanding under GAP-183.
- Local TypeScript/build, migrations/RLS, tests and mobile/browser acceptance remain owner-deferred.

## Acceptance
- Added source contract tests for per-store snapshots, FX conversion, parent persistence and customer mobile display. Tests are authored but not executed here.
