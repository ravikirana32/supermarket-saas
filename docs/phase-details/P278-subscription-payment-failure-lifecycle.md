# P278 — Subscription Payment Failure Lifecycle

**Status:** Source implementation delivered; provider/runtime validation pending
**Base:** P277 / f7176e87106ebccfb8e8337c50c971cee46a08f8

## Delivered
- Added signed provider payment-failure callback at POST /api/platform/subscription-payments/fail.
- Validates raw-body HMAC using PAYMENT_ADAPTER_SECRET and accepts machine-readable failure codes only.
- Binds provider event ID, payload hash and payment attempt; exact duplicate callback delivery is idempotent and conflicting event reuse is rejected.
- Successful attempts cannot be failed; failed attempts are terminal and require a new payment attempt with a new idempotency key.
- Persists failure timestamp/event evidence and an audit event transactionally.

## Remaining
- Hosted checkout initiation still requires a concrete PSP adapter and configured provider credentials; this phase does not fabricate a checkout URL or provider contract.
- Migration, provider sandbox, concurrency, build/typecheck and browser validation were not run. GitHub Actions remain manually disabled.
