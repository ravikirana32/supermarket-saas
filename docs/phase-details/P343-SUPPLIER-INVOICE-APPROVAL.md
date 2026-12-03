# P343 — Supplier invoice maker-checker approval

## Delivered
- New supplier invoices are created with `approval_status = pending` while retaining the existing invoice posting/journal lifecycle.
- Approval/rejection requires a distinct user from the invoice creator, a mandatory reason and the existing recent-MFA gate.
- Review is serialized by a row lock and only pending invoices can transition. Exact same-user/same-decision replay is idempotent; conflicting subsequent decisions are rejected.
- Supplier invoice payment is blocked unless approval status is approved.
- Existing invoices are backfilled approved by the migration default to preserve historical operations.
- Approval events are tenant-isolated, forced-RLS and append-only.

## Not included
Supplier payment dual approval, configurable approval thresholds/delegation, statutory TDS configuration/governance, supplier portal actions and UI workflow remain open.

## Deferred acceptance
Migration/rollback, PostgreSQL/RLS/concurrency, typecheck/build, automated tests and browser acceptance are deferred for local execution.
