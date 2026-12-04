# P541 — Exchange accounting orchestration and recovery

## Delivered
- Added durable per-tenant/per-quote accounting orchestration state for exchange return COGS and replacement-sale journals.
- Orchestrator runs return COGS/disposal journals first, persists that checkpoint, then posts the replacement-sale journal.
- A retry resumes from the persisted COGS checkpoint; the underlying journal services retain their own source idempotency.
- Added a bounded 15-minute processing lease and advisory lock to prevent concurrent duplicate orchestration; fresh processing leases return processing rather than being reclaimed.
- Added tenant-scoped orchestration status listing and a finance journal-manage + recent-MFA endpoint to execute/retry the bundle.
- Extended the COGS accounting gate to allow fulfilled exchanges, since delivery proof advances the quote beyond inspection_complete.

## Validation
- Focused source contract authored, not executed.
- Migration/rollback, PostgreSQL/RLS, concurrent execution, TypeScript/build and finance acceptance remain owner-deferred.
- GAP-211 remains PARTIAL: guest exchange paths and end-to-end operational reconciliation/acceptance remain open.
