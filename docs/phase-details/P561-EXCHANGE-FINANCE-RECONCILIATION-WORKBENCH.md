# P561 — Exchange finance reconciliation and orchestration workbench

## Delivered
- Store Admin Accounting workspace now loads the existing tenant-scoped exchange lifecycle reconciliation and accounting orchestration endpoints.
- Displays flagged settlement/provider confirmation, return COGS/disposal journal, replacement-sale journal, delivery proof and orchestration discrepancies.
- Exposes a bounded process-due action through the existing finance journal-manage + recent-MFA endpoint.
- Displays orchestration attempt count, next attempt, dead-letter time and last error.
- Adds a finance/MFA-protected retry action for dead-lettered quote orchestrations.
- Lifecycle reconciliation now distinguishes dead-lettered orchestration from ordinary failed orchestration.

## Validation
- Focused source contract authored, not executed.
- TypeScript/build, API, PostgreSQL/RLS, finance workflow and browser acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
