# Storefront application

Independent white-label React/Vite storefront.

## Development
- Set `VITE_API_BASE_URL` to the API base URL (default `http://localhost:8080/api`).
- Run `pnpm --dir apps/storefront dev`.
- Route format: `/{tenantSlug}/{storefrontSlug}/{storeCode}`. Configure the web server to rewrite application routes to `index.html`.

## Scope
P20 includes published storefront configuration, product discovery/search, category filters, store availability hints, server-derived price display and SEO metadata. The cart is browser-memory only and checkout is intentionally deferred to P21. Product media currently returns metadata only; public image URL signing/CDN delivery remains open.


## Multi-store marketplace
- Browse the cross-store marketplace at `/marketplace`.
- Sign in, browse products across stores and add products to the multi-store cart. Checkout requires at least two participating stores and supports 2-10 store carts.
- Delivery checkout requires a recipient address; pickup can use online Razorpay Route payment. COD is delivery-only.
- The customer-facing UI uses the backend marketplace cart and parent-order APIs. Store-specific storefront routes remain available and link back to `/marketplace`.


## Customer order detail and cancellation/refund experience
- Marketplace customers can open a parent order detail view, inspect each seller child order, delivery status/tracking and recent parent events, then submit one idempotent cancellation/refund request across all participating stores.
- The customer request fans out to each seller's normal cancellation/refund workflow. It does not directly refund a payment; seller review/approval and Superadmin parent refund execution remain required. Partial failures are resumable using the same browser-session idempotency key.
