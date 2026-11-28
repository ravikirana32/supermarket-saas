# P98 — GR-07 Late-Capture Refund Recovery & Historical Finance Reconciliation

**Baseline:** P97 cumulative release  
**Workstream:** GR-07 / GAP-108  
**Status:** Source implementation complete; database/provider/runtime acceptance deferred

## Scope delivered

1. A tenant-scoped worker backfills missing `late_capture_refund_liability` journals for historical P95 obligations.
2. Backfill uses the obligation's original creation date, balanced entries (processor clearing debit / customer refunds payable credit), source identity and a PostgreSQL transaction-scoped advisory lock per obligation.
3. Existing journal entries are not rewritten. Finance-not-initialized tenants, missing chart accounts, functional-currency mismatch and closed fiscal periods are safely skipped and logged for operator follow-up.
4. A separate read-only worker polls provider status for `submitted` and `outcome_unknown` dispatches through the existing refund provider status adapter.
5. Every provider lookup result is stored in an append-only, forced-tenant-RLS evidence table.
6. Status lookup does not dispatch or resend refunds and does not set terminal refund state. Only the P97 signed confirmation/failure callback can do that.

## Runtime commands

- `pnpm billing:late-capture-refund-finance-backfill-worker`
- `pnpm billing:late-capture-refund-reconciliation-worker`

Configure `REFUND_PROVIDER_ADAPTERS_JSON` with provider status lookup capability before enabling reconciliation. Run workers under a process supervisor and monitor safe summary logs. Do not treat provider lookup `accepted` as proof of refund settlement.

## Validation

- P98 source verification: 10/10 PASS
- P98 recovery contract: 6/6 PASS
- P97 callback verification and contract: 12/12 + 12/12 PASS
- P96 dispatch verification and contract: 11/11 + 10/10 PASS
- P95 recovery verification and contract: 8/8 + 9/9 PASS
- TypeScript worker syntax checks and package JSON parsing: PASS

PostgreSQL migration execution, forced-RLS/concurrency/rollback testing, finance-period backfill against real tenant data, provider sandbox polling, notification delivery and full POS/customer/finance E2E were not run in this environment. These remain final local/deployed validation tasks.

## Gap decision

GAP-108 remains PARTIAL. No global gap status promotion is claimed. The master register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED and 2 DEFERRED.
