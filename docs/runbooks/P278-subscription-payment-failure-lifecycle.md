# P278 Subscription Payment Failure Runbook

1. Apply 202611300220-subscription-payment-failure-lifecycle.sql after P277.
2. Configure PAYMENT_ADAPTER_SECRET and exact raw-body HMAC signing in x-payment-signature.
3. Send terminal provider payment failures to POST /api/platform/subscription-payments/fail with providerCode, eventId, attemptId, amountMinor, currencyCode and machine-code failureCode.
4. Exact duplicate event/payload/attempt delivery is idempotent. Event ID reuse with altered payload or another attempt is rejected.
5. Failed attempts are terminal. After resolving the provider issue, create a new attempt with a new idempotency key.
6. Roll back with database/migrations/rollback/202611300220-subscription-payment-failure-lifecycle.rollback.sql.

Acceptance still required: migration apply/rollback/reapply, HMAC tests, duplicate/conflicting event tests, success/failure race, provider sandbox, typecheck/build and tenant browser acceptance.
