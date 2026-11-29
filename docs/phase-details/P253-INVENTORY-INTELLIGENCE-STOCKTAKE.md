# P253 — Inventory Intelligence and Advanced Stocktake

## Delivered
- Stocktake scope can include zero-stock combinations by enumerating active variants across active warehouse locations.
- Blind-count mode masks system quantities from count responses and detail reads until the stocktake is submitted.
- Optional movement freeze is enforced at the database stock-movement insert boundary for affected stocktake lines.
- Freeze can be released by cancelling draft, counting or submitted stocktakes with a reason.
- Batch-level stocktake lines are captured and must reconcile to the variant-level counted quantity before submission.
- Posting validates that aggregate and per-batch stock have not changed since the snapshot, then posts idempotent batch-specific adjustments through the existing inventory movement service.
- Added forward/rollback migration, batch count and cancellation APIs, source contract tests and CI wiring.

## Validation boundaries
- Source tests are CI-wired but have not been executed in this authoring environment.
- PostgreSQL trigger/RLS, migration rollback, movement concurrency and stocktake posting integration require disposable database CI execution.
- GAP-083 is resolved at source level; GAP-086 remains open for runtime acceptance. No production readiness is claimed.
