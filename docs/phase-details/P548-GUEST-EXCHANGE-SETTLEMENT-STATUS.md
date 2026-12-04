# P548 — Guest exchange settlement visibility and route integrity

## Delivered
- Added a guest-session scoped settlement status endpoint for exchange quotes.
- Returns settlement amount/type/status, latest payment attempt status and checkout URL, and refund status/amount/confirmation timestamp.
- Enforces tenant, store, order, quote and resolved guest-session user ownership; does not accept a caller-supplied customer/user identity.
- Added the missing explicit storefront imports for exchange quote create/accept/cancel/list functions, preventing reliance on undeclared symbols.
- Provider credentials and internal provider secrets are not returned.

## Validation
- Source regression contract authored, not executed.
- Guest token lifecycle, PostgreSQL/RLS, TypeScript/build and browser acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
