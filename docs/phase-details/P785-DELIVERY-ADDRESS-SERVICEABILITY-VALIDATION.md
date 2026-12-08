# P785 — Delivery address validation before serviceability pricing

## Delivered
- Added a server-side address validator invoked at the start of `quoteDelivery`, before opening the tenant transaction and before service-zone matching.
- Requires a bounded city name and 2–3 character alphanumeric state code.
- Applies country-aware postal validation: India defaults to six numeric PIN digits when country is omitted; other country codes use a bounded alphanumeric postal format.
- Requires latitude and longitude together when coordinates are supplied and enforces geographic numeric ranges.
- Preserves existing zone matching, fee/tax calculation, slot rules and tenant isolation.

## Validation
- Focused source contract authored, not executed.
- TypeScript/build, API, checkout integration, PostgreSQL/RLS and customer browser/mobile acceptance remain owner-deferred.
- GAP-170 remains PARTIAL for complete checkout serviceability orchestration and delivery capacity; GAP-172 remains OPEN for geocoding and customer location permission/verified distance.
