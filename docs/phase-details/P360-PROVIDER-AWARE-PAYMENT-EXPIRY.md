# P360 — Provider-aware commerce payment expiry and reservation release

## Delivered
- Expiry worker now reconciles expired direct-Razorpay payment links before releasing stock reservations or failing an order.
- Captured provider payments are confirmed through the existing order-payment state machine, including amount/currency/session identity checks.
- Pending links are actively cancelled with a stable provider idempotency key, then re-read; only provider-expired/cancelled links proceed to order payment_failed and reservation/loyalty release.
- Provider read/write ambiguity, missing credentials and still-pending links are deferred with retry-after and error evidence; expiry does not release stock while provider outcome is unknown.
- Worker output reports expired, reconciled and deferred counts.

## Boundaries
- Direct Razorpay payment links are reconciled. Custom payment adapters still depend on their configured callback/webhook contract and do not yet have a generic provider status/cancel capability.
- Local provider credentials/sandbox, worker scheduling, PostgreSQL, build/typecheck/tests and end-to-end acceptance remain owner-deferred.
