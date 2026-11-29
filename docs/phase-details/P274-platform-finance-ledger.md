# P274 — Platform Finance Ledger, GST and Subscription Refund Settlement

**Status:** Source implementation delivered; runtime and external-provider acceptance pending  
**Gap:** GAP-225 (OPEN → PARTIAL)  
**Base:** P273 / `2b7693daa844392c6b9dd87a860bba6e330b64ee`

## Delivered

- A platform-owned chart of accounts and general ledger, physically separate from tenant/store finance journals.
- Immutable journal headers, lines and GST snapshots; source idempotency; application-level balance checks and a deferred PostgreSQL constraint trigger that rejects unbalanced or empty journals at commit.
- Atomic invoice creation + GST snapshot + AR/revenue/tax journal posting. Tax is calculated from an effective-dated SAC rule, platform registration, tenant billing state and place of supply. GST is calculated server-side; an optional caller-supplied tax amount is only an assertion and must exactly match the server result.
- India GST split: intra-state tax allocates CGST/SGST; inter-state tax allocates IGST. State codes are numeric GST state codes and GSTIN prefixes are checked against them. Registered Indian platform billing is INR-only.
- Subscription payment confirmation posts clearing debit / AR credit in the same transaction as provider-event idempotency and invoice paid status.
- Credit notes are idempotent and cumulatively allocate tax components to avoid repeated-rounding drift. Credits against paid invoices create refund-payable liability; unpaid invoice credits reduce AR.
- Refund attempts are bounded by the credit-note amount and idempotency key. Signed provider confirmation posts refund-payable debit / payment-clearing credit in the same transaction.
- GSTR-1-oriented invoice and credit-note detail data, GST outward summary, trial-balance movements, journal listing, and invoice/credit/refund administration.
- IRP/GSP e-invoice request queue for B2B GST invoices, normalized GSTN-style request payload, signed success/failure callbacks, IRN/acknowledgement and signed QR storage. Provider credentials/network delivery remain an external adapter integration.
- Superadmin platform-finance workspace for configuration, tenant billing profiles, invoice creation, e-invoice queue, credit notes, refund attempts, ledger and GST reports.
- Platform finance read/manage permissions and audit events for invoice/credit/refund lifecycle. Platform config and tenant billing profile retain updater identity.

## Source files

- `backend/api/src/platform/finance-ledger-service.ts`
- `backend/api/src/platform/commercialization-service.ts`
- `backend/api/src/platform/commercialization-routes.ts`
- `backend/api/src/platform/finance-ledger-contract.test.ts`
- `apps/superadmin/src/main.tsx`
- `database/migrations/202611290216-platform-finance-ledger.sql`
- `database/migrations/rollback/202611290216-platform-finance-ledger.rollback.sql`

## API surface

- `GET/PUT /api/platform/finance/config`
- `PUT /api/platform/tenants/:tenantId/billing-profile`
- `POST /api/platform/tenants/:tenantId/invoices`
- `GET /api/platform/finance/ledger?from=&to=`
- `GET /api/platform/finance/invoices?tenantId=`
- `POST /api/platform/invoices/:invoiceId/credit-notes` (idempotency key required)
- `POST /api/platform/credit-notes/:creditNoteId/refund-attempts`
- `POST /api/platform/invoices/:invoiceId/e-invoice-submissions`
- `GET /api/platform/finance/e-invoice-queue`
- Signed callbacks: `/api/platform/subscription-payments/confirm`, `/api/platform/subscription-refunds/confirm`, `/api/platform/subscription-einvoices/confirm`, `/api/platform/subscription-einvoices/fail`

## Accounting entries

| Source event | Debit | Credit |
|---|---|---|
| Subscription invoice | Subscription AR | Subscription revenue + output CGST/SGST/IGST |
| Confirmed payment | Payment clearing | Subscription AR |
| Credit note on unpaid invoice | Subscription credits + output GST reversal | Subscription AR |
| Credit note on paid invoice | Subscription credits + output GST reversal | Customer refund payable |
| Confirmed refund settlement | Customer refund payable | Payment clearing |

All amounts are stored as integer minor units. Each journal is balanced before insertion and rechecked by PostgreSQL at transaction commit.

## Remaining external/legal acceptance

- Configure the correct SAC classification and rate for the platform's exact service, effective date and registration facts using an authoritative government notification/circular. This implementation intentionally does not hardcode a rate or make a legal classification decision.
- Connect a licensed/authorized GSP/IRP transport adapter with credentials, network retries, token lifecycle, rate limits and sandbox/production certification. The queue and signed callbacks are the application boundary, not proof of IRP submission.
- Validate applicability thresholds, invoice schema, B2B/export/SEZ/RCM cases, cancellation windows, signed QR/IRN verification and GST return schema with the appointed tax professional/provider.
- GSTR-1-oriented detail exports are source data for review; they do not file returns with GSTN.
- Pre-P274 open invoices/payment attempts and credit notes without P274 ledger evidence are not silently backfilled; payment/refund settlement fails closed and affected invoices must be reconciled/reissued under the configured GST profile. Local typecheck/build, migration/rollback, deferred-trigger behavior, transaction rollback, concurrency, provider sandbox and browser acceptance were not executed. GitHub Actions are manually disabled; local validation remains the final gate.

## Next

P275 — subscription renewal, dunning and customer recovery communications (GAP-221, GAP-222, GAP-227).
