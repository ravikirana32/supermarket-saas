# P311 — Scheduled Razorpay Payment Link Reconciliation

## Scope
- Add a tenant-isolated durable reconciliation checkpoint per commerce payment and provider Payment Link session.
- Add a bounded, SKIP LOCKED worker for aged pending or failed Razorpay commerce payment attempts, with retry backoff and a finite late-payment observation window.
- Read the provider Payment Link and, only when it reports paid, re-fetch the linked payment. Verify tenant/payment/order notes, session identity, amount, currency and captured payment identity before confirming locally.
- Reuse the existing payment confirmation transaction and idempotent provider event handling. Late captures after order expiry are retained as paid and surfaced for refund review by the existing confirmation path; the worker does not infer failure from age or expiry.
- Persist pending/expired/unknown/captured reconciliation outcomes and governed provider-read operations.
- Add migration/rollback, contract probe and worker setup entry.

## Safety boundaries
- Expired or not-found provider state never marks a payment failed or releases stock; existing order-expiry policy remains authoritative.
- No refund is dispatched by this worker. Refund/chargeback automation and seller settlement reconciliation remain separate.
- Provider sandbox, migration/rollback, PostgreSQL/RLS/concurrency, typecheck/build, test execution and production scheduler acceptance are deferred for owner-run validation.
