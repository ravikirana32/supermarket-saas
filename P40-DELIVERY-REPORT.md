# P40 Delivery Report — GR7-10 Durable Provider Callback Reconciliation

## Delivered

1. Added migration `202611250059-gr07-provider-callback-reconciliation.sql` for tenant-scoped provider callback reconciliation cases. Provider event identity is unique per tenant/provider/event, and the table has forced RLS.
2. Payment callbacks that arrive with a distinct event ID after a tender is already confirmed now persist a reconciliation case before returning `reconciliationRequired`.
3. Refund callbacks that arrive with a distinct event ID after a refund is already confirmed now persist a reconciliation case before returning `reconciliationRequired`.
4. Added `GET /billing/provider-reconciliation` with status, owner-type and limit filters.
5. Added `POST /billing/provider-reconciliation/:caseId/resolve`, protected by recent MFA and `billing.provider.reconcile`. Resolution requires a meaningful note and supports resolved/rejected outcomes plus an optional provider reference.
6. Resolution updates review metadata only. It does not mutate already-confirmed tenders/refunds or post another financial journal.
7. Added contract tests and updated GR7-10 plan, master register and remediation history.

## Changed source

- `backend/api/src/billing/service.ts`
- `backend/api/src/billing/advanced-service.ts`
- `backend/api/src/billing/advanced-routes.ts`
- `backend/api/src/billing/advanced-contract.test.ts`
- `database/migrations/202611250059-gr07-provider-callback-reconciliation.sql`
- `docs/open-gaps/GAP-REMEDIATION-HISTORY.md`
- `docs/open-gaps/MASTER-OPEN-GAPS-REGISTER.md`
- `GR-07-PLAN.md`

## Validation boundaries

- TypeScript transpilation diagnostics are checked for all changed TypeScript files.
- Migration and API structure are checked with static assertions.
- Full semantic typecheck and Vitest are not run because dependencies are not installed in this environment.
- Migration is not executed; PostgreSQL, forced-RLS, rollback, concurrency, live provider and E2E tests are not claimed.

## Gap status

GAP-101 remains **PARTIAL**. No gap status or count is promoted in P40.
