# Storefront application

Independent white-label React/Vite storefront.

## Development
- Set `VITE_API_BASE_URL` to the API base URL (default `http://localhost:8080/api`).
- Run `pnpm --dir apps/storefront dev`.
- Route format: `/{tenantSlug}/{storefrontSlug}/{storeCode}`. Configure the web server to rewrite application routes to `index.html`.

## Scope
P20 includes published storefront configuration, product discovery/search, category filters, store availability hints, server-derived price display and SEO metadata. The cart is browser-memory only and checkout is intentionally deferred to P21. Product media currently returns metadata only; public image URL signing/CDN delivery remains open.
