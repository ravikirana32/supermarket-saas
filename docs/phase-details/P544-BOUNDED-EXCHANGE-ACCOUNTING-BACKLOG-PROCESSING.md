# P544 — Bounded exchange accounting backlog processing

## Delivered
- Added a tenant-scoped backlog selector for inspection-complete/fulfilled exchanges whose settlement is confirmed and whose replacement-sale journal or return accounting effects remain outstanding.
- Added bounded sequential processing (1–25 quotes per request) through the P541/P542 recoverable accounting bundle.
- Per-quote failures are isolated and returned in the batch result; successful quotes continue processing.
- Added a finance journal-manage + recent-MFA endpoint to trigger due backlog processing.
- Existing per-quote advisory lock, lease, idempotent COGS journals and replacement-sale journal remain the concurrency/replay controls.

## Validation
- Source regression contract authored, not executed.
- No scheduled worker is claimed; processing is explicitly operator-triggered.
- PostgreSQL/RLS, concurrent API, TypeScript/build and finance acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
