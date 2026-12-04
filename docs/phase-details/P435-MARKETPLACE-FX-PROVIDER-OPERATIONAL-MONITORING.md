# P435 — Marketplace FX provider operational monitoring

## Delivered
- Marketplace FX provider quote requests record best-effort success/failure observations with currency pair, provider source, latency, quote-as-of timestamp and bounded failure classification.
- Telemetry write failures are isolated from checkout and never invalidate an otherwise valid quote.
- Added append-only user-scoped observation storage, platform read RLS policy and indexed bounded history.
- Added a permission-gated Superadmin health endpoint with success/failure counts, success rate, average/maximum latency, latest status, last success/failure and quote freshness.
- Added a Superadmin FX provider health panel with recent provider attempts. Provider URLs, credentials and customer/order details are not persisted or exposed.

## Boundaries
- Monitoring covers the configured Frankfurter-compatible provider path. Identity and manually configured-rate fallbacks are not external provider calls and are not included.
- Finance sign-off, provider SLA alert thresholds, automated incident escalation and production acceptance remain open.
- Local migration/RLS, typecheck/build, API and Superadmin browser validation remain owner-deferred.

## Acceptance
- Added a focused source contract test; authored but not executed in this environment.
