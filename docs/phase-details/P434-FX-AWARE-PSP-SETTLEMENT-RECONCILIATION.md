# P434 — FX-aware PSP provider settlement reconciliation

## Delivered
- Provider settlement statements can now reconcile when the PSP settlement currency differs from the tenant's configured functional currency.
- Reconciliation resolves the latest tenant-owned exchange rate effective on the settlement date; missing rates fail closed.
- Stores the exact exchange-rate row identity, rate, source, functional currency and converted gross/refund/fee/tax/net values on the provider statement batch.
- Finance settlement batch and source allocations retain the original provider settlement currency and amounts for statement traceability.
- The posted GL journal is expressed in the tenant functional currency. Independent minor-unit rounding is balanced through explicit realized FX gain or loss lines (5700/4210).
- Existing same-currency settlements continue using an identity rate; previously reconciled legacy batches are not silently reinterpreted with a newly introduced FX rate.
- Batch detail responses expose the persisted FX snapshot and functional-currency totals.

## Controls
- Tenant-scoped effective-date lookup; no external rate is inferred at reconciliation time.
- Provider and bank reported net payout must still match the statement's exact settlement-currency net.
- Missing FX data is a hard stop; the exchange-rate record is not overwritten.
- Added migration and rollback for rate provenance and functional-currency amount snapshots.

## Boundaries
- This is finance reconciliation using the tenant's approved exchange-rate ledger, not an automatic bank feed.
- Provider operational monitoring, bank feed automation and finance sign-off remain outstanding.
- Local TypeScript build, PostgreSQL/RLS, concurrent reconciliation and accounting acceptance remain owner-deferred.

## Acceptance
- Added P434 source contract tests; authored but not executed in this environment.
