# P38 Delivery Report — GR7-10 Exchange Settlement and Accounting

## Baseline integrity finding

The supplied P37 cumulative ZIP was checksum-verified (`b9e6249820821077769ccd168eccc975f6cbb61f15cd8d5a56a80636c81c168e`), but the archive did not contain `P37-DELIVERY-REPORT.md` and its `advanced-service.ts` still had the earlier orchestrator that did not persist `billing.exchanges`; the existing adjustment guard also rejected exchange adjustments. Migration 057 was present but unused by the service. P38 therefore closes that source/archive mismatch as part of its work. The ZIP contents, not the prior handoff narrative, were treated as authoritative.

## Delivered

1. **Durable atomic exchange aggregate.** `createAtomicExchange` now checks parent idempotency before quote calculation, locks the parent idempotency key, validates the exchange quote against the posted return adjustment and replacement bill, and persists the parent `billing.exchanges` record in the same tenant transaction as the return and replacement mutations. Changed-payload replays fail closed.
2. **Net customer settlement.** Checkout accepts a separately persisted exchange credit. The applied credit is the lesser of the return value and replacement value; the customer tenders only the positive due balance. Even exchanges can complete without a tender. Customer refunds are created only for the residual refund amount and remain tied to a confirmed original tender. Payment confirmation includes the applied exchange credit when determining whether the replacement bill is fully paid.
3. **Accounting linkage.** A posted exchange return creates an idempotent balanced journal: debit sales returns and output GST reversal, credit customer refunds payable. Replacement POS sale journal posting now debits applied exchange credit from customer refunds payable alongside confirmed tenders. Confirmed exchange refunds settle the customer refunds payable liability rather than double-counting sales returns and tax reversals.
4. **Exchange receipt and audit evidence.** Added `GET /billing/exchanges/:exchangeId/receipt`, returning original and replacement bill receipts, return-line dispositions, exchange credit, refund states, quote snapshot and linked journal references.
5. **Migration 058.** Added `billing.exchange_bill_credits` with tenant RLS, foreign keys, unique bill/idempotency constraints and immutable applied-credit evidence. Migration 057 remains the parent exchange aggregate migration.
6. **Promotion guard.** Exchange posting rejects promotions until quote and post pricing can guarantee equivalent promotion allocation.

## Remaining boundaries

- External payment capture and refund execution are not performed by the exchange endpoint. Non-cash customer-due tenders remain pending until the configured payment adapter confirms them; cash tenders use the existing open-shift requirement.
- Replacement sale journal posting continues through the existing `postSalesSource(pos_bill)` finance workflow after the replacement bill is posted. The exchange receipt reports whether the linked journal exists; the exchange endpoint does not silently fabricate a replacement journal when the bill is still awaiting provider confirmation.
- Customer refund intents remain pending until the existing cash/provider confirmation workflow runs. The residual refund liability is settled by the existing refund journal path when confirmation succeeds.
- The exchange return journal uses the existing generic output-GST reversal account 2100, matching the existing POS refund journal convention. Component-level GST allocation for exchange returns is not introduced here.
- Zero-value exchanges are rejected. Promotions are rejected for now.
- PostgreSQL migrations 057/058 were not executed in this environment. Full semantic TypeScript typecheck, Vitest, database/RLS, rollback, concurrency, provider callback and UI/E2E validation were not run because project dependencies and a database runtime are unavailable.

## Gap status

- **GAP-101 remains PARTIAL** until migrations, full runtime integration, provider settlement and operational acceptance are verified.
- No overall gap status is promoted in this source-only increment.
- The existing master register contains differing count snapshots: its latest summary table reports 96 OPEN / 98 PARTIAL / 39 RESOLVED / 2 DEFERRED (235 rows), while GR7 history records 79 OPEN / 82 PARTIAL / 31 RESOLVED / 2 DEFERRED (194 unique IDs). P38 preserves both historical snapshots and does not claim a reconciled total.

## Changed source

- `backend/api/src/billing/service.ts`
- `backend/api/src/billing/advanced-service.ts`
- `backend/api/src/billing/advanced-routes.ts`
- `backend/api/src/billing/advanced-contract.test.ts`
- `backend/api/src/finance/service.ts`
- `database/migrations/202611250058-gr07-exchange-credit-ledger.sql`
- `docs/phase-details/P38-GR7-10-EXCHANGE-SETTLEMENT-ACCOUNTING.md`
- `docs/open-gaps/MASTER-OPEN-GAPS-REGISTER.md`
- `docs/open-gaps/GAP-REMEDIATION-HISTORY.md`
- `GR-07-PLAN.md`
