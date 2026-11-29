# P277 Subscription Refund Recovery Runbook

## Apply and configure

1. Apply migrations through `202611290219-subscription-refund-recovery.sql`.
2. Confirm `PAYMENT_ADAPTER_SECRET` is configured and the payment provider sends the exact raw-body HMAC in `x-payment-signature`.
3. Confirm provider refund webhooks include stable event IDs, refund attempt ID, amount and currency. Provider failure events must include a stable machine-readable `failureCode`.

## Refund workflow

1. Create a refund attempt from the credit note using the platform subscription-management permission.
2. Submit the attempt to the configured provider using the returned attempt ID, amount, currency and provider code.
3. On provider success, call the signed `/api/platform/subscription-refunds/confirm` endpoint.
4. On provider failure, call the signed `/api/platform/subscription-refunds/fail` endpoint with `failureCode`.
5. Inspect the Superadmin platform finance invoice details for attempt status, provider reference, failure code and event metadata.
6. After correcting the provider-side failure, create a new refund attempt with a new idempotency key. Failed attempts do not consume the credit-note refundable balance.

## Replay and terminal-state behavior

- Exact duplicate delivery with the same provider, event ID, payload hash and refund attempt is idempotent.
- Reusing an event ID with a different payload or refund attempt is rejected.
- A successful refund is terminal; a later failure callback cannot reverse it.
- A failed attempt is terminal; a later success callback cannot settle it. Retry through a new attempt.
- Pending and succeeded attempts reserve credit-note refundable capacity. Failed attempts do not.
- Failure codes are machine codes only; do not send customer names, email addresses, PAN, card details or free-form provider messages.

## Required acceptance (not run)

- Invalid/missing signature rejected; valid signature accepted.
- Same callback repeated returns replay success without duplicate ledger journal or audit transition.
- Same event ID with altered payload or different attempt rejected.
- Failure callback marks attempt failed, writes audit evidence and does not post refund-settlement journal.
- Retry with a new key creates a new pending attempt; old failed attempt remains visible and does not consume credit-note capacity.
- Failure after success and success after failure are rejected.
- Partial refunds cannot exceed credit-note total across pending and succeeded attempts.
- Migration apply/rollback/reapply, typecheck/build, provider sandbox and Superadmin browser acceptance.
