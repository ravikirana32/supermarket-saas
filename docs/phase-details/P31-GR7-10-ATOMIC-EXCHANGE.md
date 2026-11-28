# P31 — GR7-10 Atomic POS Exchange Execution

Date: 2026-11-25
Baseline: P30 cumulative ZIP, including GR7-01 through GR7-09.

## Phase result

**Status: IN PROGRESS — NOT ACCEPTED AS COMPLETE**

This increment is a transaction-boundary and implementation-readiness pass. It does not claim atomic exchange posting is delivered. No master gap status is promoted.

## Verified baseline behavior

- `POST /billing/exchanges/quote` validates return quantities and prices replacement lines using the existing POS quote path.
- The quote endpoint is explicitly non-mutating.
- `createAdjustment` explicitly rejects `type: exchange`, preventing the old return-only adjustment path from masquerading as a completed exchange.
- `createCheckout` owns its own transaction and performs price, tender, stock reservation/issue and bill creation inside that transaction.
- `createAdjustment` separately owns its own transaction and writes the return adjustment, stock restoration and serial return operations.
- The two services therefore cannot be safely composed by calling one after the other. A failure after the return commits but before replacement checkout commits would leave a one-sided exchange.

## Work required before GAP-101 can be closed

1. Extract transaction-aware checkout posting primitives that accept a caller-owned Sequelize transaction; preserve the existing public checkout API as a wrapper.
2. Extract transaction-aware return-adjustment posting primitives on the same basis.
3. Add a single exchange orchestrator that:
   - locks the original bill and its bill lines;
   - binds a stable idempotency key to a normalized request fingerprint;
   - validates net returnable quantities and original tender allocation;
   - prices replacement items using the existing pricing/tax rules;
   - posts the return and replacement bill under one database transaction;
   - issues/receives stock and batch/serial movements under that same transaction;
   - applies customer-due collection or customer-refund intent according to settlement;
   - writes balanced accounting journals and exchange linkage;
   - emits a linked exchange receipt;
   - returns the original result for exact replay and rejects key reuse with changed input.
4. Add concurrency, rollback, duplicate-event, RLS and accounting integration tests against PostgreSQL.
5. Wire cashier UI to the execution endpoint only after server commit semantics are verified.

## Explicit non-goals for this increment

- Do not call `createAdjustment` followed by `createCheckout` as a substitute for atomicity.
- Do not mark GAP-101 resolved from a quote-only preview.
- Do not generate a final exchange receipt before both legs commit.
- Do not claim runtime validation without running the target database and application test suites.

## Gap register impact

No gap statuses changed. Recorded counts remain:

- OPEN: 79
- PARTIAL: 82
- DEFERRED: 2
- RESOLVED: 31
- Outstanding: 163 / 194

GAP-101 remains PARTIAL.
