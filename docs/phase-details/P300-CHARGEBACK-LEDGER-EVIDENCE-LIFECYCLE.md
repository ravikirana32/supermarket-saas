# P300 — Chargeback Ledger and Dispute Evidence Lifecycle

## Chargeback accounting
- Every provider-originated commerce order dispute creates a durable idempotent posting outbox reserve event in the same transaction as the dispute snapshot. Existing commerce disputes are backfilled with reserve and known terminal outcome events by the migration.
- Reserve: debit 1110 Chargeback receivable / credit 1020 Payment processor clearing.
- Provider-confirmed won: debit 1020 / credit 1110 to release the reserve.
- Provider-confirmed lost: debit 5800 Chargeback loss expense / credit 1110.
- Terminal postings are mutually exclusive and cannot post until the reserve journal has posted.
- Posted journals are linked to an append-only tenant-scoped chargeback ledger. Finance setup, fiscal-period or account gaps leave the outbox pending for operator reconciliation rather than dropping a financial event.
- Finance APIs expose posting history and MFA-protected reconciliation.

## Evidence retention and legal holds
- Tenant owners configure an explicit retention period (30–3650 days). No statutory retention period is assumed; without a configured policy, evidence remains retained.
- New and existing evidence files receive retention records. Eligibility requires an expired configured retention date, a terminal dispute, no active legal hold and no in-flight or ambiguous provider evidence submission.
- Tenant owners can place/release dispute-level legal holds with recent MFA and append-only audit events.
- Deletion uses the configured HTTPS storage gateway exact-object contract: POST /objects/delete with {objectKey,sha256}, a stable idempotency-key, and a response {deleted:true,objectKey,sha256} matching the request.
- Deletion failures remain visible and retryable with the same idempotency key. Evidence metadata and lifecycle events remain immutable.

## API additions
- GET /api/finance/chargebacks
- POST /api/finance/chargebacks/reconcile (finance.journal.manage + recent MFA)
- GET /api/billing/refund-disputes/evidence-retention
- PUT /api/billing/refund-disputes/evidence-retention/policy (recent MFA)
- POST /api/billing/refund-disputes/:disputeId/evidence/legal-hold (recent MFA)
- POST /api/billing/refund-disputes/evidence-retention/process (recent MFA)

## Acceptance boundaries
- P300 is source implementation only. The storage gateway must implement the documented idempotent exact-object deletion contract before physical deletion can operate.
- Local migration/rollback, PostgreSQL RLS/concurrency, finance initialization/fiscal-period posting, TypeScript/build, automated tests, storage gateway integration and browser acceptance remain deferred to the user's local validation window.
- No statutory retention period or legal compliance certification is claimed. Tenant policy must be selected with legal/accounting review.