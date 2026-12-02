# P280 — Subscription Entitlement Enforcement and Tenant Billing Portal

**Status:** Source implementation delivered; validation pending

## Delivered
- Transactional monthly usage enforcement with per-tenant/metric serialization, replay-first idempotency and fail-closed entitlement checks.
- Tenant-scoped portal, invoice detail and payment-history APIs.
- Store Admin subscription workspace shows plan/status/period, entitlement usage, invoice print/save-PDF and payment attempts; open invoices initiate P279 hosted checkout.

## Deferred
PostgreSQL concurrency, migration/runtime, typecheck/build, provider and browser/printer acceptance remain for local validation.
