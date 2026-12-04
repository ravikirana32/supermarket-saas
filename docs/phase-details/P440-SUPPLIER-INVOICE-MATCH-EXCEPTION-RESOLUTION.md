# P440 — Supplier invoice three-way match exception resolution

## Delivered
- Purchase-order and GRN price discrepancies now create tenant-scoped finance match exceptions with source match references, invoice line, currency and signed variance.
- Existing PO and GRN price discrepancies are backfilled into the exception queue.
- Finance users can list exceptions and independently accept, reject, require a supplier credit note or mark a dispute; MFA is required and the original matching actor cannot resolve their own exception.
- GRN line match quantities and variance are synchronized to invoice lines only after the complete invoice quantity is matched against the same PO line and every discrepancy is accepted.
- Supplier invoice payment is blocked while any match exception remains unresolved, any started three-way match is incomplete, or a non-zero cost variance has not been applied.
- Cost-variance application now requires all linked match exceptions to be accepted.
- Added Store Admin exception queue, tenant RLS, append-only event evidence, migration and rollback.

## Boundaries
- Accepted variance still requires the existing cost-variance application workflow before payment; a credit-note-required or disputed outcome remains blocked.
- This phase does not automate supplier credit-note issuance or external tax-authority dispute filing.
- Local migration/backfill, concurrency, TypeScript/build, API and Store Admin browser acceptance remain owner-deferred.

## Acceptance
- Added P440 source contract tests; authored but not executed in this environment.
