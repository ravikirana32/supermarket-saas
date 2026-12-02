# P281 GST and E-Invoice Operations Runbook

1. Apply `database/migrations/202612020222-platform-einvoice-automation.sql` after P280.
2. Configure `PLATFORM_EINVOICE_ADAPTERS_JSON` as a JSON map keyed by provider code. Each entry requires public HTTPS `endpoint`, public HTTPS `cancelEndpoint`, provider-issued `bearerToken` (16+ characters), and optional `timeoutMs`.
3. Provider submit response must include eventId, IRN, acknowledgementNumber, acknowledgementDate, signedInvoice and signedQr. Cancellation response must include eventId, cancellationReference and cancelledAt.
4. Start `pnpm --dir backend/api platform:einvoice-worker`; one pass: `pnpm --dir backend/api platform:einvoice-worker -- --once`.
5. Monitor `GET /api/platform/finance/e-invoice-queue`. Transient failures retry with exponential backoff; after eight attempts the operation is marked failed for operator review.
6. Cancel a submitted IRN with `POST /api/platform/invoices/:invoiceId/e-invoice-cancellation`, supplying a reason and unique idempotencyKey. The IRN remains submitted until provider confirmation.
7. Review GSTR-1 invoice/credit-note details and `GET /api/platform/finance/gstr3b?from=<ISO>&to=<ISO>`. GSTR-3B output is preparation-only; input tax credit and statutory categories are not represented.
8. Roll back with `database/migrations/rollback/202612020222-platform-einvoice-automation.rollback.sql`.

Never treat a queued submission/cancellation as a statutory acknowledgement. Provider certification, GSTN filing, PostgreSQL, typecheck/build and browser acceptance remain required.
