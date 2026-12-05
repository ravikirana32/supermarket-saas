# P615 — Chargeback manual retry audit evidence

## Delivered
- Dead-lettered chargeback posting retry requires an 8–500 character finance review reason.
- Requeue and immutable retry event are written in the same tenant transaction.
- Event records actor, prior attempt count, reason and timestamp.
- Retry history table uses forced tenant RLS and append-only mutation protection.
- Chargeback queue and Superadmin panel display retry count and latest review evidence.

## Validation
- Focused source regression contract authored, not executed.
- Migration/rollback, PostgreSQL/RLS, API/build/browser, finance and provider acceptance remain owner-deferred.
- GAP-139 remains PARTIAL.
