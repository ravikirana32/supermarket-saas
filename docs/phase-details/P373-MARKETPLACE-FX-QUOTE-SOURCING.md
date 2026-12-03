# P373 — Marketplace FX quote sourcing and immutable snapshots

## Delivered in source
- Added an optional Frankfurter-compatible FX provider configured through `MARKETPLACE_FX_PROVIDER_URL`; requests are bounded by a 10-second timeout and require HTTPS except localhost development.
- Quotes are validated for base/quote identity, positive finite rate, valid date and maximum 48-hour age. Provider errors or stale/invalid quotes fail checkout closed.
- Existing `MARKETPLACE_FX_RATES_JSON` remains an explicit fallback when no provider URL is configured.
- Checkout stores the quote source, as-of timestamp, rate and currency pair as an immutable parent saga context JSON snapshot; each child saga step continues to persist its local/settlement currencies, rate and source.
- Multi-currency settlement totals continue to use integer minor units and deterministic 8-decimal rate scaling with half-up rounding.

## Remaining
- GAP-184 remains PARTIAL pending provider onboarding/operational monitoring, multi-currency PSP settlement reconciliation and finance sign-off.
- Runtime provider sandbox, PostgreSQL migration/RLS, concurrency, build/typecheck and E2E validation remain owner-deferred.
