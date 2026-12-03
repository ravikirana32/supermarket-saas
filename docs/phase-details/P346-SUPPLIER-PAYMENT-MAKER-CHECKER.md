# P346 — Supplier payment maker-checker approval

## Delivered
- Supplier payment initiation now queues a tenant-scoped approval request rather than posting immediately.
- A different authenticated finance user must approve or reject with a reason and recent MFA.
- The requester cannot approve their own payment request.
- Approved requests invoke the existing payment posting service, retaining FX, TDS, invoice balance, idempotency and journal behavior.
- Approval replay reuses the payment idempotency key, preventing duplicate posting after interrupted requests.
- Added a tenant-isolated review queue API, append-only review evidence and migration/rollback.

## Remaining
- GAP-204 remains PARTIAL: effective-dated statutory TDS sections/rates/thresholds/exemptions, supplier portal workflow and operational acceptance remain open.
- No gaps are marked RESOLVED by this phase. Local migration, RLS, concurrency, typecheck/build, tests and UI/browser acceptance remain owner-deferred.
