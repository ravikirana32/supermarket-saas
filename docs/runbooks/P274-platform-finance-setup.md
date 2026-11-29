# P274 Platform Finance Setup and Acceptance Runbook

## Before issuing invoices

1. Apply migrations in order through `202611290216-platform-finance-ledger.sql`.
2. Configure platform finance through `PUT /api/platform/finance/config` using a platform finance manager token:
   - legal entity name;
   - GSTIN and numeric GST state code (if registered);
   - INR currency for registered GST operation;
   - service SAC code;
   - effective-dated rate in basis points;
   - authoritative source reference (notification/circular and clause).
3. Configure each customer's legal name, GSTIN (if registered), numeric state code and billing address through `PUT /api/platform/tenants/:tenantId/billing-profile`.
4. Verify the tenant's plan currency matches the configured platform finance currency.

Do not use an assumed GST rate. Obtain the applicable SAC/rate, registration and place-of-supply decision from the organization's GST professional. Existing pre-P274 invoices, payment attempts and credit notes are not automatically backfilled with GST snapshots or platform journals. They fail closed at settlement; reconcile them and issue a new P274-compliant invoice/profile workflow before accepting payment or refund callbacks.

## Invoice and payment workflow

1. Generate the subscription invoice with period start/end. The API calculates tax from the configured effective-dated rule; an optional taxMinor assertion can be supplied and is rejected if it differs.
2. Confirm invoice response contains a GST snapshot and ledger source entry.
3. Create a payment attempt through the tenant subscription payment endpoint.
4. The payment provider posts a raw-body HMAC-signed callback to `/api/platform/subscription-payments/confirm`.
5. Verify the invoice transitions to paid and the platform ledger has a clearing debit and AR credit.

## Credit and refund workflow

1. Create a credit note with a unique idempotency key and a reason.
2. Verify credit-note tax snapshot allocation and ledger reversal. A paid invoice creates refund payable.
3. Create a refund attempt bounded by the credit-note remaining refundable balance.
4. Provider posts a raw-body HMAC-signed callback to `/api/platform/subscription-refunds/confirm`.
5. Verify refund attempt success and refund-payable / clearing journal. Replay the callback and verify no duplicate journal.

## E-invoice workflow

1. Queue a B2B invoice using an approved GSP/IRP adapter provider code.
2. Adapter reads `GET /api/platform/finance/e-invoice-queue`, submits the normalized payload to the configured IRP and returns a signed callback to `/api/platform/subscription-einvoices/confirm`.
3. Failed provider attempts report to `/api/platform/subscription-einvoices/fail`; a failed queue item can be retried.
4. Verify IRN, acknowledgement, signed invoice and signed QR are persisted. Validate the IRN and QR with the IRP/GSTN tools.

## Reporting

Use `GET /api/platform/finance/ledger?from=<ISO>&to=<ISO>` for journal, trial-balance movement, GST outward summary and GSTR-1-oriented invoice/credit-note detail. Use `GET /api/platform/finance/invoices` for invoice snapshots and e-invoice/credit/refund status.

## Required local acceptance (not run in this phase)

- TypeScript typecheck and builds for API and superadmin.
- Apply and rollback migration on clean PostgreSQL; reapply after rollback.
- Deferred trigger rejects unbalanced and one-line journals at commit.
- Invoice/payment/credit/refund transactions roll back atomically on injected failure.
- Concurrent duplicate invoice, payment, credit-note, refund and webhook requests produce one source journal each.
- Tenant profile access and platform permission checks cannot be bypassed.
- Validate GST rounding, intra/inter-state split, effective-date boundaries and credit-note cumulative allocation.
- IRP/GSP sandbox tests, signed QR/IRN verification, GSTR-1 reconciliation and browser E2E.
