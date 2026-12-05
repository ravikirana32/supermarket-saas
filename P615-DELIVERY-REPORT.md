# P615 Delivery Report

Manual retry of dead-lettered commerce chargeback postings now requires a finance review reason. The requeue and append-only tenant-scoped retry event are committed in one transaction, preserving the actor, prior attempt count, reason and timestamp. The chargeback queue exposes retry count and the latest manual review evidence.

## Validation
- Focused source regression contract authored, not executed.
- Migration/rollback, PostgreSQL/RLS, API/build/browser, finance and provider acceptance remain owner-deferred.
- GAP-139 remains PARTIAL; no global gap count/status promotion is made.
