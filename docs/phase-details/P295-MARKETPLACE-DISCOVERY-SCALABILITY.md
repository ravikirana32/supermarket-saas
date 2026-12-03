# P295 — Marketplace Discovery Scalability

## Source implementation
- Replaced the sequential active-tenant scan on public marketplace listing with a shared denormalized search projection and one indexed query.
- Added generated full-text search plus city, state/postal, store-type, featured/accepting-orders and category indexes.
- Added source synchronization triggers for storefront publication, store lifecycle, registered address, discovery profile and operating-hours changes. Refresh applies active tenant/store, published storefront and marketplace-visibility rules.
- Preserved existing filters, distance calculations, open-now behavior and delivery-serviceability hints. Checkout remains authoritative.
- Added daily per-store impressions/clicks, click-through analytics and cumulative click-based ranking.
- Added a tenant/store-permission-protected Store Admin discovery analytics API.

## Deferred acceptance
Migration/rollback execution, PostgreSQL trigger/RLS validation, query plans, high-cardinality load testing, TypeScript/build, automated tests and browser/mobile acceptance remain deferred to the user's local validation window. No production-scale performance or production acceptance is claimed.
