# P25 — Store Discovery

## Objective
Let customers discover participating supermarkets across tenants, compare published store information and choose a store before shopping.

## Database
Migration `202611240021-store-discovery.sql` adds tenant-owned `commerce.store_discovery_profiles` with:
- Marketplace visibility and accepting-orders switches.
- Featured placement.
- Discovery category codes.
- Service cities and postal codes.
- Optional approximate delivery radius (0–250 km).
- Customer-facing pickup and delivery instructions.
- Tenant RLS and lookup/GIN indexes.
- `storefront.discovery.manage` permission inherited by roles already holding `storefront.manage`.

Existing store address latitude/longitude and operating-hours rows are reused. The migration does not fabricate coordinates or operating hours.

## Public APIs
- `GET /api/public/marketplace/stores`
  - `search`, `city`, `stateCode`, `postalCode`, `storeType`, `category`, `fulfilment`, `latitude`, `longitude`, `radiusKm`, `openNow`, `featured`, `limit`, `offset`.
  - Coordinate pair required together; radius requires coordinates.
  - Returns published and active stores with marketplace visibility enabled.
  - Results include location/contact, currency, minimum order, delivery/pickup flags, featured/accepting status, service-area profile, operating-hour summary, current-open calculation and optional distance.
  - `deliveryServiceability` is a hint (`configured_match`, `within_radius`, `outside_radius`, `check_at_checkout`, `not_configured_for_location`, `not_offered`), not an authoritative delivery commitment.
- `GET /api/public/marketplace/stores/:tenantSlug/:storeSlug/:storeCode`
  - Returns one public store detail, only when tenant is active, store active, storefront published and discovery visibility enabled.

## Tenant management APIs
Requires authenticated tenant context, active store membership and `storefront.discovery.manage`:
- `GET /api/stores/:storeId/discovery`
- `PUT /api/stores/:storeId/discovery`

Profile fields:
- `showInMarketplace`, `acceptingOrders`, `featured`
- `categoryCodes[]`, `serviceCities[]`, `servicePostalCodes[]`
- `deliveryRadiusKm`
- `pickupInstructions`, `deliveryInstructions`

The API is available for integration into the future admin application; no admin web application exists in this repository yet.

## Search implementation
- Reads active tenant IDs, then performs tenant-RLS-scoped public storefront queries per tenant.
- Does not expose draft/suspended storefronts or inactive stores.
- Search supports display/store name, store code, city/locality, state, postal/service area, store type, category, fulfilment, featured and open-now filters.
- Haversine distance is calculated in SQL only when coordinates are supplied; optional radius filter excludes stores without valid coordinates.
- Store operating hours are returned as weekday/time summaries; current-open is calculated using the store timezone.
- Results are ranked by featured, distance when supplied, then display name; pagination is applied after aggregation.

## Mobile integration
- Common Expo customer app has store search, city and text filters, delivery/pickup filter, result cards and store selection.
- Selected tenant slug/store slug/store code are persisted and existing product/catalogue flow continues.
- Manual tenant/store slug/code entry and deep-link entry remain available.
- Location permission and device GPS capture are intentionally not introduced in this phase.

## Limitations and safety
- Service-area matching is approximate and informational. P21 checkout must still validate postal code/city, actual delivery zone, capacity, fee, cutoff and slot before accepting delivery.
- No geocoding provider or coordinates are generated; stores without coordinates cannot participate in radius search.
- Hours are read-only; no hours CRUD, holiday calendar, special closure or overnight-hours handling.
- Sequential tenant enumeration is suitable as an initial implementation, not a high-scale federated marketplace index. Add a search projection/cache when tenant volume requires it.
- Admin UI for discovery profile management is not present.
- PostgreSQL runtime, RLS, query-plan, geo-distance and device tests remain pending.
