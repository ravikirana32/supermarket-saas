# P391 — Maker-checker journal reversal governance

## Delivered
- Replaced the public direct journal reversal action with a tenant-scoped, idempotent reversal request. The request captures the intended reversal date, controlled reason code, explanation and idempotency key.
- Added a pending request queue and MFA-protected approve/reject action. The reviewer must be a different user from the requester.
- Approval creates and posts the linked reversal journal in the same database transaction that approves the request. The existing `createJournalInTransaction` fiscal-period guard requires the selected reversal date to fall in an open period.
- Added append-only request/review events, tenant RLS, DB-enforced request identity immutability and pending-to-approved/rejected transition guards, unique active request protection and rollback migration.
- Reversal-of-reversal is blocked both at request creation and approval; a journal can only have one linked reversal. The original posted journal is not modified.

## API
- `POST /finance/journals/:journalId/reverse` — creates a pending request and returns HTTP 202.
- `GET /finance/journal-reversal-requests` — lists tenant-scoped requests.
- `POST /finance/journal-reversal-requests/:requestId/review` — MFA-protected approve/reject decision.

## Acceptance
- Added `scripts/p391-journal-reversal-governance.test.mjs` and root `test:p391-journal-reversal-governance` command.
- The source contract is authored but not executed here. PostgreSQL migration/RLS, API authorization, concurrency, build and finance/accounting acceptance remain owner-deferred.
