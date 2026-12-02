# P279 Subscription Hosted Checkout Runbook

1. Apply `database/migrations/202612020221-subscription-payment-sessions.sql` after P278.
2. Configure the existing payment adapter URL/provider/secret/origin allowlist.
3. Set `PAYMENT_ADAPTER_SUBSCRIPTION_RETURN_URL` to the tenant billing return page and `PAYMENT_ADAPTER_SUBSCRIPTION_CALLBACK_URL` to the public API `/api/platform/subscription-payments/confirm` endpoint.
4. Create a tenant invoice and payment attempt through the existing subscription APIs.
5. Call `POST /api/tenant/:tenantSlug/subscription/payment-attempts/:attemptId/session` and redirect to the returned allowlisted `checkoutUrl`.
6. Read status through `GET /api/tenant/:tenantSlug/subscription/payment-attempts/:attemptId/session`. Browser return is informational only.
7. Provider must honor the idempotency key and send the existing raw-body HMAC-signed confirmation payload.
8. Roll back with `database/migrations/rollback/202612020221-subscription-payment-sessions.rollback.sql`.

Provider sandbox, migration apply/rollback, concurrency, typecheck/build and browser acceptance remain deferred.
