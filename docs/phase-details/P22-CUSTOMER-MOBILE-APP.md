# P22 — Customer Mobile App

## Goal
Deliver the first common marketplace customer application using React Native + Expo, connected to the existing tenant-aware identity, published storefront, persistent cart, checkout and order APIs.

## Delivered source
- Added `apps/customer-mobile`, an Expo SDK 52 / React Native 0.76 TypeScript application.
- Added sign-in against `POST /api/auth/login`; access and refresh tokens are stored with `expo-secure-store`. The app does not log credentials or tokens.
- Added tenant slug context for authenticated API requests (`x-tenant-slug`). Tenant membership remains enforced by the backend; the app does not treat a tenant selector as authorization.
- Added published store selection using the existing public storefront lookup. The public storefront response now includes the store UUID needed to create a customer cart. The app currently asks for tenant slug, storefront slug and store code; marketplace-wide store search is P25.
- Added product listing/search using the public catalogue endpoint, including variant, server quote and stock availability data.
- Added persistent cart creation, add/remove, and reload using P21 commerce endpoints.
- Added checkout using the server's price/tax calculation and inventory reservation. Client-supplied prices, taxes and delivery fees are never sent.
- Added delivery address capture in the checkout request and COD selection for delivery. Pickup is exposed only when enabled by the storefront; COD pickup is not offered.
- Online payment is explicitly blocked in the app because P21 has no provider session/redirect SDK. The app does not show a successful payment state without a server confirmation.
- Added customer order list, detail and event timeline.
- Added profile display/edit fields as local request context; a dedicated profile update/address-book API does not yet exist.
- Added loading, empty, error and stock-out states; AI functionality is not present or enabled.

## API contract notes
- Public requests: `/public/storefront/:tenantSlug/:storeSlug/:storeCode` and its `/products` resource.
- Authenticated requests include `Authorization: Bearer <accessToken>` and `x-tenant-slug`.
- Commerce operations: `/commerce/carts`, `/commerce/carts/:cartId`, `/commerce/carts/:cartId/lines`, `/commerce/checkout`, `/commerce/orders` and `/commerce/orders/:orderId`.
- The app uses the current P21 checkout DTO: cart ID, idempotency key, payment method, fulfilment method, optional delivery address, customer note and customer profile. It does not send financial amounts.
- Public storefront now returns `storeId` (an opaque identifier) so the client can create a cart for the selected store.

## Known limitations
- Registration, invitation and password reset are not present in the existing identity API; sign-in requires an already-active user with tenant membership.
- Store discovery is manual until P25 marketplace discovery APIs are delivered.
- Branded tenant applications, white-label build variants and deep-link branding are P23.
- Online PSP SDK/session/redirect, refunds and payment-result polling remain open.
- COD checkout is supported only for delivery. Pickup checkout requires an integrated supported payment method.
- Customer address book and dedicated profile update APIs remain open; address is captured per checkout only.
- Push notification token registration/delivery, loyalty, reviews, privacy consent and deletion workflows are deferred to P24.
- No Expo device build, API runtime, PostgreSQL, end-to-end or physical device tests were run in this phase.

## Run locally
From `apps/customer-mobile`:

```bash
npm install
npx expo start
```

Set API base URL to the reachable API origin ending in `/api` (for a physical phone, use the development machine's LAN address, not `localhost`). The user must enter a tenant slug and a published storefront slug/store code. An active tenant membership is required.
