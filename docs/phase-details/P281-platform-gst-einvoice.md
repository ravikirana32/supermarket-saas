# P281 — Platform GST Returns and IRP/GSP E-Invoice Lifecycle

**Status:** Source implementation delivered; statutory/provider acceptance pending

## Delivered
- Configurable provider-neutral IRP/GSP submit and cancel adapters with HTTPS endpoint validation, bearer credentials, bounded timeouts and stable idempotency.
- Durable worker with SKIP LOCKED claims, leases, attempt history, bounded exponential retry and terminal failure visibility.
- Submission response validates event ID, 64-hex IRN, acknowledgement number/date, signed invoice and signed QR before using the immutable invoice tax snapshot.
- Adds reasoned, idempotent cancellation requests for submitted IRNs; provider confirmation is required before marking an IRN cancelled.
- Adds GSTR-3B preparation totals from outward invoice and credit-note tax snapshots, plus Superadmin queue, cancellation and return views.
- Adds migration/rollback, worker, environment example, source contract, runbook and roadmap/gap tracking.

## Provider contract
Submit POST uses the immutable request payload, bearer auth and `Idempotency-Key: platform-einvoice:<invoiceId>:<requestHash>`. Response requires eventId, 64-hex irn, acknowledgementNumber, ISO acknowledgementDate, signedInvoice object and signedQr. Cancel POST requires invoiceId, IRN, reason and requestId; response requires eventId, cancellationReference and cancelledAt.

## GST return boundary
GSTR-3B is a preparation summary of platform outward subscription invoices less credit-note tax snapshots. Input tax credit, reverse-charge, exempt/zero-rated/non-GST classifications and GSTN filing acknowledgement are explicitly unavailable. It must not be filed as a complete statutory return until those source records and professional review exist.

## Deferred
Provider sandbox/production certification, GSTN filing, PostgreSQL/runtime, typecheck/build and browser acceptance remain deferred to local validation and external statutory onboarding.
