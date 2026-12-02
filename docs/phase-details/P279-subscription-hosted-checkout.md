# P279 — SaaS Subscription Hosted Checkout

**Status:** Source implementation delivered; provider/runtime acceptance pending  
**Base:** P278 / 4b9d766970b1b9fb612415fe01146c93e0f16bcf

## Delivered
- Adds a provider-neutral hosted checkout session for tenant subscription payment attempts using HMAC-SHA256, stable idempotency, bounded timeout and strict HTTPS checkout-origin allowlisting.
- Adds subscription-specific return/callback configuration, separate from commerce checkout.
- Adds tenant-scoped session initiation and status APIs; persists provider session identity, expiry and every attempt.
- Reuses valid sessions, recovers stale request leases, applies retry cooldown, and rejects terminal/superseded payment attempts.
- Only the existing signed subscription payment confirmation callback can settle an invoice and post the platform ledger.
- Adds forward/rollback migration, source contract, environment example, runbook and roadmap/gap tracking.

## Adapter contract
POST configured session endpoint with tenant/invoice/attempt/amount/currency and fixed return/callback URLs. Headers: `x-payment-signature` (HMAC-SHA256 hex) and `idempotency-key`. Response: `sessionId`, `checkoutUrl`, `expiresAt`. URL origin must exactly match configured HTTPS origins; expiry must be 15 seconds to one hour ahead.

## Deferred
Provider credentials/sandbox, PostgreSQL apply/rollback, concurrency/runtime, typecheck/build and browser acceptance are deferred to the user's local validation window.
