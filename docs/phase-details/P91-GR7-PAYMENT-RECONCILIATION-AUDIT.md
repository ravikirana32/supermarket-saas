# P91 — GR-07 Payment Reconciliation Audit History

**Baseline:** P90 cumulative archive  
**Scope:** GAP-095 / GAP-108 operational reconciliation controls

## Delivered
- Added tenant-scoped append-only `billing.payment_reconciliation_case_events` history for provider-capture reconciliation and partial-payment recovery cases.
- Operator resolve/reject actions append actor, outcome, note, optional provider/bank reference and timestamp in the same transaction as the case state transition.
- Reservation resume actions also append a dedicated `resume_reservations` event after successful reservation renewal and case closure.
- Added a permission-protected, tenant-scoped, bounded history API: `GET /billing/payment-reconciliation/events` with optional `caseType`, `caseId`, and `limit` filters.
- Added migration `202611260077`, forced RLS, append-only trigger, verification probe and package scripts.

## Safety
- Audit insertion and state mutation share the same tenant transaction; if audit insertion fails, the case transition rolls back.
- The event table has no update/delete lifecycle. Database trigger rejects mutation.
- Existing MFA requirement remains on resolution and reservation-resume actions.
- This phase records operator decisions; it does not itself post a payment, refund, inventory movement or finance journal.

## Validation
- P91 source contract probe: 9/9 PASS.
- P90 convergence regression and earlier P86–P89 regression probes are retained in the cumulative archive; not re-run in this packaging pass unless explicitly reported.
- PostgreSQL migration/RLS execution, transaction rollback, concurrency and authenticated API E2E remain deferred to final local validation.

## Gap status
GAP-095 and GAP-108 remain PARTIAL. No status promotion is claimed. Register totals remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.
