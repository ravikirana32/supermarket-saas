# P62 — GR-07 GAP-094 Partially Paid Pending-Bill Recovery

## Objective

Implement an operational recovery action for a POS bill that has received a partial payment but remains `pending_payment` after its stock reservations expire.

## Implemented

1. **Governed resume endpoint**
   - Added `POST /billing/pending-payment-recovery/:caseId/resume`.
   - Requires recent MFA and the existing `billing.payment.reconcile` tenant permission.
   - Requires an operator note.

2. **Strict eligibility checks**
   - Recovery case must be open and tenant-scoped.
   - Bill must still be `pending_payment`, have a positive paid amount and a positive remaining balance.
   - Confirmed tender amounts plus exchange-credit ledger amounts must exactly equal `bills.paid_minor`.
   - No open payment-provider reconciliation case may remain for the bill.
   - At least one active reservation must exist and every active reservation must be expired according to the PostgreSQL clock.

3. **Atomic stock recovery**
   - Locks the recovery case and bill, tenders and active reservations.
   - Releases expired reservations from stock and batch balances.
   - Releases linked serial-unit reservations.
   - Appends inventory release movements with case-specific idempotency keys.
   - Re-reserves every bill line through the existing FEFO/batch/serial-aware reservation helper using a unique recovery scope.
   - Marks the recovery case resolved only after all reservations have been renewed.
   - Any error rolls back the entire operation; the bill remains pending payment and can receive its remaining tender confirmations.

4. **Contract coverage**
   - Added shared eligibility contract and tests for bill status, positive balance, paid-ledger consistency, open provider reconciliation and reservation expiry.

## Safety boundaries

- The action does not fabricate or alter payment confirmations.
- It does not change the amount already paid or the outstanding balance.
- It does not post the bill or issue stock; normal payment confirmation still controls final posting.
- It refuses recovery while provider payment reconciliation remains open.
- The existing manual case resolve/reject endpoint remains available for governed administrative closure; the new `/resume` endpoint performs actual stock recovery.

## Validation performed

- Node TypeScript syntax checks passed for service, routes, contract, test and expiry worker.
- Runtime eligibility contract probe passed 7 assertions.
- Static source checks verify MFA/permission guards, tenant transaction scope, stock/batch/serial release, fresh reservation scope and case resolution after reservation renewal.
- Vitest suite not run because dependencies are absent.
- PostgreSQL RLS, transaction rollback, concurrency and live API/inventory E2E were not run.

## Gap status

- GAP-094 remains PARTIAL.
- Provider-specific refund APIs and external provider certification remain outstanding.
