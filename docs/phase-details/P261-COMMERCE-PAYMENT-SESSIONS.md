# P261 — Hosted Commerce Payment Session Initiation

## Delivered
- Fail-closed environment configuration for adapter URL, provider code, HMAC secret, fixed return URL, fixed callback URL and exact HTTPS checkout-origin allowlist.
- Production adapter/return/callback URLs must be HTTPS; checkout origins are exact HTTPS origins in every environment.
- Authenticated API verifies payment belongs to the current tenant/customer, provider code matches the configured provider and payment/order remain pending.
- Outbound adapter request uses HMAC-SHA256 over exact JSON body, a stable payment-scoped idempotency key and a 10-second timeout.
- Adapter response is bounded by session ID, HTTPS checkout URL, exact allowlisted origin and expiry between now and one hour.
- Provider session identity, hosted checkout URL and expiry are persisted on the payment record. Concurrent session requests reuse the saved valid session.
- Storefront exposes online payment only when configured and redirects to the returned allowlisted hosted session. COD remains available.
- Existing signed provider callback remains the only path that marks an order paid/confirmed.
- Migration 143/rollback, environment example, contract tests and CI wiring.

## Adapter contract
- POST configured session endpoint with JSON containing tenant/payment/order identity, amount/currency, customer contact, fixed return URL and fixed callback URL.
- Headers: x-payment-signature (lowercase HMAC-SHA256 hex) and idempotency-key (commerce-payment-session:<paymentId>).
- Return JSON: sessionId, checkoutUrl, expiresAt (ISO-8601).
- Adapter must honor the idempotency key and return the same session for retries.
- Callback must use the existing signed /commerce/payment-adapter/confirm contract and exact payment amount/currency.

## Boundaries
- This is a provider-neutral adapter contract, not a certified Razorpay/Stripe/PayU SDK integration.
- Adapter credentials, callback URL reachability, named PSP sandbox certification, browser return/deep-link handling, payment status polling, refunds and chargebacks remain.
- No redirect result or client-side signal marks a payment paid; only verified provider callback processing does.
- Runtime/API/PostgreSQL/provider/browser/mobile acceptance is not executed here.
