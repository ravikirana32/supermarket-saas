# P298 — Razorpay Standard Checkout Runbook

## Environment
Set these values in the API environment:
- RAZORPAY_STANDARD_CHECKOUT_ENABLED=true
- RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET (Razorpay test keys first)
- RAZORPAY_PAYMENT_LINK_WEBHOOK_SECRET (the secret configured for the Payment Links webhook; keep the existing marketplace Route webhook secret separate)
- RAZORPAY_PAYMENT_CALLBACK_URL=https://<api-host>/api/commerce/razorpay/payment-link/return
- RAZORPAY_PAYMENT_RETURN_URL=https://<storefront-origin>

The callback URL must be publicly reachable by Razorpay. Set the return URL to the storefront origin only; the API derives /:tenantSlug/:storefrontSlug/:storeCode from the order. Production URLs must use HTTPS. Never expose the key secret or webhook secret to the browser.

## Razorpay Dashboard
Configure a webhook endpoint:
`https://<api-host>/api/commerce/razorpay/payment-links/webhook`

Subscribe to `payment_link.paid` and configure the same secret as RAZORPAY_PAYMENT_LINK_WEBHOOK_SECRET. Keep the existing marketplace Route webhook endpoint/events configured separately. Do not point marketplace transfer events at the Standard Checkout handler.

## Checkout flow
1. Authenticated or guest storefront checkout creates the local order/payment and requests the provider session.
2. The API creates a non-partial INR Standard Payment Link with a unique local payment reference and returns the hosted short URL.
3. The customer completes payment on Razorpay-hosted checkout.
4. Razorpay redirects to the API callback. The API verifies the callback signature, fetches the link and payment from Razorpay, validates the captured amount/currency/reference/session and confirms the local order payment.
5. Razorpay also sends payment_link.paid to the webhook endpoint. The webhook signature is verified against the raw body and the same payment is reconciled idempotently.
6. The API redirects the customer to the configured storefront return URL. The storefront should continue polling its existing payment-status endpoint until the local order status is confirmed.

## Provider constraints
- INR only and full payment only in this phase.
- A local payment UUID plus session-attempt number is used as Razorpay reference_id. Stale in-flight attempts reuse their prior reference for recovery; expired links get a new reference on the next session attempt.
- Callback is a browser redirect, not a substitute for server-to-server webhooks. Both are enabled and both verify provider authenticity.
- Refunds, chargeback ledger posting and automated reconciliation are handled in subsequent Section F phases.

## Deferred acceptance
The user will execute Razorpay test-mode payment success/failure, callback/webhook replay, unknown-outcome retry, expiry, provider dashboard registration, migration/rollback, typecheck/build, automated tests and browser/mobile E2E locally.
