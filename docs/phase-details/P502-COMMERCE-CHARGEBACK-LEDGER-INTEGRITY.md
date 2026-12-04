# P502 — Commerce chargeback ledger posting integrity

## Delivered
- Added a tenant-scoped, bounded, read-only audit across chargeback posting outbox, chargeback ledger and finance journal entries/lines.
- Flags posted outbox rows missing chargeback ledger evidence.
- Verifies the linked journal exists, is posted, and carries the exact commerce_chargeback source type and outbox ID.
- Validates event-specific debit/credit account mapping and exact amount, total debit/credit balance and two-line posting shape.
- Flags chargeback ledger evidence attached to outbox rows that are not posted.
- Added a finance-read-protected API and Superadmin diagnostics.

## Validation
- Regression contract authored, not executed.
- PostgreSQL/RLS/query plan, API, TypeScript/build, browser and finance acceptance remain owner-deferred.
- GAP-139 remains PARTIAL; this does not automate external PSP dispute actions.
