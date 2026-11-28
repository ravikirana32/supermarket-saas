# P61 — GR-07 GAP-090 Exchange Integrity and Settlement Recovery

## Objective

Strengthen the existing atomic exchange workflow and make unresolved external settlement outcomes visible from the durable exchange receipt. This phase does not claim to perform or certify an external provider settlement.

## Implemented

1. **Applied-credit linkage assertion**
   - The atomic exchange transaction now updates the exchange-credit ledger row with the newly created exchange aggregate ID.
   - The update returns the linked row and verifies exactly one row was linked.
   - The amount, currency and exchange ID must match the values calculated by the server.
   - Missing or mismatched linkage throws an error inside the transaction, causing the return, replacement checkout, journals and exchange aggregate to roll back together.

2. **Receipt-level settlement recovery projection**
   - Exchange receipt now includes the replacement bill's current status.
   - It exposes replacement tender status and provider references.
   - It exposes open payment reconciliation cases associated with the replacement bill.
   - It exposes linked refund retry jobs and whether provider-reference conflict evidence exists.
   - It derives a read-only settlement status: `settled`, `pending_payment`, `refund_pending`, `reconciliation_required`, or `failed`.
   - The projection does not change tender, refund, bill, stock, journal or provider state.

3. **Contract coverage**
   - Added contract tests for customer-due, customer-refund and even exchanges.
   - Added tests for pending, confirmed, failed and ambiguous settlement outcomes.
   - Added tests for missing and mismatched applied-credit linkage.

## Atomicity behavior

The exchange workflow continues to compose the return adjustment, return journal, replacement checkout/stock/tenders, optional refund intent and exchange aggregate under one tenant-scoped transaction. P61 adds a final assertion that the applied exchange credit is linked to exactly the expected aggregate before commit. A failed assertion aborts the transaction.

## Validation performed

- Node TypeScript syntax checks passed for `advanced-service.ts`, `exchange-settlement-contract.ts` and its test file.
- Runtime contract probe passed 10 assertions covering settlement-state derivation and applied-credit linkage guards.
- Static source checks confirm the exchange credit update uses `RETURNING`, checks exact amount/currency/exchange ID, and is performed within the existing transaction.
- Vitest suite not run because project dependencies are absent.
- PostgreSQL migration/transaction rollback/RLS/concurrency tests and provider sandbox/API E2E were not run.

## Gap status

- GAP-090 remains PARTIAL.
- No gap counts changed.
- Provider settlement execution and deployed PostgreSQL/runtime acceptance remain outstanding.
