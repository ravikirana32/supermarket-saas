# P32 Delivery Report — GR7-10 Transaction-Composable Return Primitive

**Status: PARTIAL IMPLEMENTATION — NOT ACCEPTED AS COMPLETE**

## Baseline
P31 cumulative Supermarket SaaS source, including GR7-01 through GR7-09 and the P31 atomic-exchange boundary assessment.

## Delivered
- `backend/api/src/billing/advanced-service.ts`: `createAdjustment` now accepts an optional `Transaction` supplied by a caller.
- When supplied, approval creation, adjustment sequencing, bill/line locks, adjustment rows, serial return transitions, stock balance restoration and stock movement writes execute on the supplied transaction.
- The function does not commit or roll back a caller-owned transaction. Existing calls without the optional argument retain the previous `withTenantTransaction` wrapper.
- Exchange type continues to fail closed; no unsafe return-only exchange can be posted.

## Not delivered / remaining
- `createCheckout` is not yet transaction-composable and still owns its transaction boundary.
- No combined exchange endpoint/orchestrator, original tender allocation, customer due/refund collection, exchange journal, linked exchange receipt or runtime atomicity proof.
- Sequentially invoking return and checkout remains unsafe and is not supported.

## Gap status
GAP-101 remains PARTIAL. No gap status changed. Reconciled register: 194 unique gaps — 79 OPEN, 82 PARTIAL, 2 DEFERRED, 31 RESOLVED; 163 outstanding.

## Validation
- Source-level inspection confirms the optional transaction is passed to all transaction-bound database operations in `createAdjustment`.
- TypeScript typecheck, Vitest, PostgreSQL migration/RLS, rollback, concurrency and API runtime tests were not run.
- This phase must not be represented as a completed atomic exchange.

## Next
P33 continues GR7-10 by extracting transaction-aware checkout creation and then integrating both legs under one tenant transaction.
