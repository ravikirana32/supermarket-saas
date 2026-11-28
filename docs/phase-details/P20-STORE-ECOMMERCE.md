# P20 — Store Ecommerce

## Delivered source scope
- Storefront configuration per active store: unique storefront slug, display name, tagline/description, theme colors, currency/locale, support contacts, delivery/pickup flags, minimum-order threshold and SEO metadata.
- Store-level permission-gated configuration and publish/draft/suspend lifecycle APIs.
- Public published-storefront endpoints resolved by tenant slug + storefront slug + store code; unpublished or inactive stores are not exposed.
- Public catalogue browsing based on active products, active variants, tenant assortment and optional store assortment.
- Category listing/filtering, search by product name/SKU/barcode, pagination and variant detail.
- Store stock availability hints derived from store-linked warehouse stock balances.
- Customer-facing price/tax totals derived from the existing ecommerce price-list and pricing quote engine; no client-provided price is trusted.
- Public endpoints use the existing rate-limit middleware.
- Independent React/Vite storefront app with responsive white-label theme, product discovery, category/search controls, product detail modal and in-memory cart display.
- SEO title/description metadata is applied from published storefront configuration.

## Routes
Admin (authenticated, tenant/store permissions):
- `GET /api/stores/:storeId/storefront`
- `PUT /api/stores/:storeId/storefront`
- `POST /api/stores/:storeId/storefront/status`

Public:
- `GET /api/public/storefront/:tenantSlug/:storeSlug/:storeCode`
- `GET /api/public/storefront/:tenantSlug/:storeSlug/:storeCode/categories`
- `GET /api/public/storefront/:tenantSlug/:storeSlug/:storeCode/products`
- `GET /api/public/storefront/:tenantSlug/:storeSlug/:storeCode/products/:variantId`

## Frontend
- `apps/storefront` is a separate React/Vite application.
- Set `VITE_API_BASE_URL` and configure reverse-proxy history fallback.
- Route format: `/{tenantSlug}/{storefrontSlug}/{storeCode}`.

## Boundaries / not yet delivered
- Cart is in-memory only; no persistent server cart.
- Checkout, customer identity/guest checkout, order creation, inventory reservation, fulfilment slots, delivery fees and payment integration are P21.
- Product media returns metadata only; object storage/CDN signed URLs and real image rendering are pending.
- Delivery/pickup flags are configuration only; no address validation, serviceability or slot capacity engine.
- No custom-domain/SSL/domain verification, tenant vanity domain mapping, SSR, sitemap generation or structured data.
- No store-admin UI for configuring storefront; configuration APIs are available.
- GST rules still require finance/legal validation under existing GAP-007/GAP-038/GAP-041.
- Store availability is an indicative stock snapshot, not a reservation or checkout guarantee.

## Security / data isolation
- Storefront configuration writes require authenticated tenant resolution, active store context and store permissions.
- Public reads first resolve an active tenant and then run tenant-scoped queries in `withTenantTransaction`.
- Product, assortment, media and inventory queries include tenant predicates and store predicates.
- Public responses do not expose internal object keys, supplier data or cost prices.
- Storefront table has forced tenant RLS.

## Verification boundary
Source syntax transpilation and static contract checks are included. No live database migration, API integration, browser build, tenant-isolation runtime test, price/tax test-vector test, inventory concurrency test or deployment test was executed.
