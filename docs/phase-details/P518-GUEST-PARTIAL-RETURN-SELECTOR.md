# P518 — Guest partial-return selector

## Delivered
- Added a rate-limited guest-session returnable-line lookup scoped to the guest session user and store.
- Extended guest return request validation to accept explicit order-line IDs and quantities.
- Guest storefront now uses the guest token to load remaining returnable quantities and present the same partial-return selector as authenticated customers.
- Legacy guest payloads remain compatible and default to full-order scope in the service.

## Validation
- Focused source contract authored, not executed.
- Guest session integration, API, TypeScript/build and browser acceptance remain owner-deferred.
- GAP-211 remains PARTIAL for remaining return lifecycle and marketplace delivery convergence.
